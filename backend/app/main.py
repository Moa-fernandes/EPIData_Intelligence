from __future__ import annotations

import csv
import io
import math
import psycopg
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from epidata.ingest.inmet_connector import DEFAULT_DB_URL

app = FastAPI(
    title="EPIData Intelligence API",
    version="0.3.0-mvp",
    description="API de apoio à vigilância epidemiológica e pesquisa (Dengue e Gastroenterite - RJ).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _suppress_small_cell(casos: int, taxa: float | None) -> tuple[int | str, float | None]:
    if casos < 5:
        return "<5", None
    return casos, taxa


def _compute_lag_correlations(
    epi_rows: list[tuple[int, int, int]],
    clima_rows: list[tuple[int, int, float | None, float | None]],
    max_lag: int = 8,
) -> list[dict]:
    """Calcula correlação de Pearson entre clima (precipitação e temp) em lag 0..8 SE e casos."""
    epi_map = {(ano, se): float(casos) for ano, se, casos in epi_rows}
    prec_map = {(ano, se): prec for ano, se, prec, _ in clima_rows if prec is not None}
    temp_map = {(ano, se): temp for ano, se, _, temp in clima_rows if temp is not None}

    # Ordena chaves semanais (ano * 100 + se)
    sorted_keys = sorted(set(epi_map.keys()) | set(prec_map.keys()) | set(temp_map.keys()))
    idx_map = {k: i for i, k in enumerate(sorted_keys)}

    def pearson(xs: list[float], ys: list[float]) -> float | None:
        n = len(xs)
        if n < 4:
            return None
        mx = sum(xs) / n
        my = sum(ys) / n
        num = sum((a - mx) * (b - my) for a, b in zip(xs, ys))
        den = math.sqrt(sum((a - mx) ** 2 for a in xs) * sum((b - my) ** 2 for b in ys))
        if den == 0:
            return None
        return round(num / den, 3)

    results = []
    for lag in range(0, max_lag + 1):
        p_x, p_y = [], []
        t_x, t_y = [], []
        for i, k in enumerate(sorted_keys):
            lag_idx = i - lag
            if lag_idx < 0:
                continue
            k_lag = sorted_keys[lag_idx]
            if k in epi_map:
                y_val = epi_map[k]
                if k_lag in prec_map and prec_map[k_lag] is not None:
                    p_x.append(float(prec_map[k_lag]))
                    p_y.append(y_val)
                if k_lag in temp_map and temp_map[k_lag] is not None:
                    t_x.append(float(temp_map[k_lag]))
                    t_y.append(y_val)

        results.append({
            "lag_semanas": lag,
            "corr_precipitacao": pearson(p_x, p_y),
            "corr_temperatura": pearson(t_x, t_y),
            "n_observacoes": max(len(p_x), len(t_x)),
        })
    return results


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence"}


@app.get("/api/v1/summary")
def get_summary(
    municipio: str = Query(default="3304557"),
    ano: int | None = Query(default=None),
) -> dict:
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

            if ano is not None:
                cur.execute(
                    """
                    SELECT eixo, granularidade, ano, periodo_num, casos_brutos, taxa_100k
                    FROM series_epidemiologicas
                    WHERE codigo_ibge_7 = %s AND ano = %s
                    ORDER BY eixo, ano, periodo_num
                    """,
                    (municipio, ano),
                )
            else:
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

            cur.execute(
                """
                SELECT codigo_estacao, distancia_km, ano, semana_epi,
                       precipitacao_mm, temp_media_c, umidade_media_pct, dias_validos
                FROM clima_semanal_rj
                WHERE codigo_ibge_7 = %s
                ORDER BY ano, semana_epi
                """,
                (municipio,),
            )
            clima_rows = cur.fetchall()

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

    clima_semanal = [
        {
            "codigo_estacao": c[0],
            "distancia_km": float(c[1]) if c[1] is not None else None,
            "ano": c[2],
            "semana_epi": c[3],
            "precipitacao_mm": float(c[4]) if c[4] is not None else None,
            "temp_media_c": float(c[5]) if c[5] is not None else None,
            "umidade_media_pct": float(c[6]) if c[6] is not None else None,
            "dias_validos": c[7],
        }
        for c in clima_rows
    ]

    dengue_for_lag = [
        (s[2], s[3], s[4])
        for s in series_rows
        if s[0] == "dengue_sinan" and s[1] == "se"
    ]
    clima_for_lag = [
        (c[2], c[3], c[4], c[5])
        for c in clima_rows
    ]
    lag_correlations = _compute_lag_correlations(dengue_for_lag, clima_for_lag, max_lag=8)

    return {
        "project": "EPIData Intelligence",
        "uf": "RJ",
        "total_municipios": len(municipios),
        "populacao_total_sidra": total_pop,
        "periodo_sidra": periodo_sidra,
        "selected_municipio": municipio,
        "municipios": municipios,
        "series": series,
        "clima_semanal": clima_semanal,
        "lag_correlations": lag_correlations,
        "limitations": [
            "Ferramenta de apoio à pesquisa e vigilância; não emite alerta oficial de surto.",
            "Gastroenterite viral no MVP é observada via proxies SIH/SIM (CID-10 A08 e A09 separados).",
            "Semanas recentes podem apresentar atraso de notificação; células < 5 suprimidas na exportação.",
        ],
    }


@app.get("/api/v1/export")
def export_series(
    municipio: str = Query(default="3304557"),
    eixo: str | None = Query(default=None),
    fmt: str = Query(default="csv", pattern="^(csv|json)$"),
):
    with psycopg.connect(DEFAULT_DB_URL) as conn:
        with conn.cursor() as cur:
            if eixo:
                cur.execute(
                    """
                    SELECT codigo_ibge_7, eixo, granularidade, ano, periodo_num, casos_brutos, taxa_100k
                    FROM series_epidemiologicas
                    WHERE codigo_ibge_7 = %s AND eixo = %s
                    ORDER BY eixo, ano, periodo_num
                    """,
                    (municipio, eixo),
                )
            else:
                cur.execute(
                    """
                    SELECT codigo_ibge_7, eixo, granularidade, ano, periodo_num, casos_brutos, taxa_100k
                    FROM series_epidemiologicas
                    WHERE codigo_ibge_7 = %s
                    ORDER BY eixo, ano, periodo_num
                    """,
                    (municipio,),
                )
            rows = cur.fetchall()

    exported = []
    for r in rows:
        casos_exibido, taxa_exibida = _suppress_small_cell(
            int(r[5]),
            round(float(r[6]), 2) if r[6] is not None else None,
        )
        exported.append({
            "codigo_ibge_7": r[0],
            "eixo": r[1],
            "granularidade": r[2],
            "ano": r[3],
            "periodo_num": r[4],
            "casos": casos_exibido,
            "taxa_100k": taxa_exibida,
        })

    if fmt == "json":
        return JSONResponse(
            content={
                "municipio": municipio,
                "eixo": eixo,
                "supressao_aplicada": "< 5 casos",
                "total_linhas": len(exported),
                "dados": exported,
            }
        )

    buf = io.StringIO()
    writer = csv.DictWriter(
        buf,
        fieldnames=["codigo_ibge_7", "eixo", "granularidade", "ano", "periodo_num", "casos", "taxa_100k"],
    )
    writer.writeheader()
    writer.writerows(exported)

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="epidata_{municipio}.csv"'},
    )
