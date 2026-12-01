from __future__ import annotations

import psycopg
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from epidata.ingest.inmet_connector import DEFAULT_DB_URL

app = FastAPI(
    title="EPIData Intelligence API",
    version="0.2.0-mvp",
    description="API de apoio à vigilância epidemiológica e pesquisa (Dengue e Gastroenterite - RJ).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence"}


@app.get("/api/v1/summary")
def get_summary(municipio: str = Query(default="3304557")) -> dict:
    with psycopg.connect(DEFAULT_DB_URL) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT m.codigo_ibge_7, m.codigo_ibge_6, m.nome, COALESCE(p.populacao, 0), COALESCE(p.ano, '2026')
                FROM municipios_rj m
                LEFT JOIN LATERAL (
                    SELECT populacao, ano
                    FROM populacao_sidra ps
                    WHERE ps.codigo_ibge_7 = m.codigo_ibge_7
                    ORDER BY ps.ano DESC
                    LIMIT 1
                ) p ON TRUE
                ORDER BY m.nome
                """
            )
            mun_rows = cur.fetchall()

            cur.execute(
                """
                SELECT eixo, granularidade, ano, periodo_num, casos_brutos, taxa_100k
                FROM series_epidemiologicas
                WHERE codigo_ibge_7 = %s
                ORDER BY eixo, ano, periodo_num
                """,
                (municipio,),
            )
            series_rows = cur.fetchall()

    municipios = [
        {
            "codigo_ibge_7": r[0],
            "codigo_ibge_6": r[1],
            "nome": r[2],
            "populacao": int(r[3]),
        }
        for r in mun_rows
    ]
    total_pop = sum(m["populacao"] for m in municipios)
    periodo_sidra = mun_rows[0][4] if mun_rows else "2026"

    series = [
        {
            "eixo": s[0],
            "granularidade": s[1],
            "ano": s[2],
            "periodo_num": s[3],
            "casos_brutos": s[4],
            "taxa_100k": round(float(s[5]), 2) if s[5] is not None else None,
        }
        for s in series_rows
    ]

    return {
        "project": "EPIData Intelligence",
        "uf": "RJ",
        "total_municipios": len(municipios),
        "populacao_total_sidra": total_pop,
        "periodo_sidra": periodo_sidra,
        "selected_municipio": municipio,
        "municipios": municipios,
        "series": series,
        "limitations": [
            "Ferramenta de apoio à pesquisa e vigilância; não emite alerta oficial de surto.",
            "Gastroenterite viral no MVP é observada via proxies SIH/SIM (CID-10 A08 e A09 separados).",
            "Semanas recentes podem apresentar atraso de notificação.",
        ],
    }
