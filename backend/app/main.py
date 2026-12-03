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


def _pearson_detail(xs: list[float], ys: list[float]) -> dict:
    n = len(xs)
    if n < 4:
        return {"r": None, "p_valor": None, "ic95": None, "n": n}
    mx = sum(xs) / n
    my = sum(ys) / n
    dx = [a - mx for a in xs]
    dy = [b - my for b in ys]
    den = math.sqrt(sum(a * a for a in dx) * sum(b * b for b in dy))
    if den == 0:
        return {"r": None, "p_valor": None, "ic95": None, "n": n}
    r = sum(a * b for a, b in zip(dx, dy)) / den
    r = max(-0.999999, min(0.999999, r))

    if abs(r) >= 0.999999:
        p_val = 0.0
    else:
        t_stat = abs(r) * math.sqrt((n - 2) / max(1e-12, 1.0 - r * r))
        # Aproximação normal da distribuição t para gl >= 2
        p_val = round(min(1.0, max(0.0, math.erfc(t_stat / math.sqrt(2.0)))), 4)

    z = 0.5 * math.log((1.0 + r) / (1.0 - r))
    se_z = 1.0 / math.sqrt(max(1, n - 3))
    lo_z = z - 1.96 * se_z
    hi_z = z + 1.96 * se_z
    lo_r = round((math.exp(2.0 * lo_z) - 1.0) / (math.exp(2.0 * lo_z) + 1.0), 3)
    hi_r = round((math.exp(2.0 * hi_z) - 1.0) / (math.exp(2.0 * hi_z) + 1.0), 3)

    return {
        "r": round(r, 3),
        "p_valor": p_val,
        "ic95": [lo_r, hi_r],
        "n": n,
    }


def _empirical_bayes_rate(
    casos: int,
    pop: int | float | None,
    prior_rate_100k: float,
    prior_strength: float = 100_000.0,
) -> float | None:
    if pop is None or pop <= 0:
        return None
    raw_rate = (float(casos) / float(pop)) * 100_000.0
    weight = float(pop) / (float(pop) + prior_strength)
    return round(weight * raw_rate + (1.0 - weight) * prior_rate_100k, 2)


def _compute_lag_correlations(
    epi_rows: list[tuple[int, int, int]],
    clima_rows: list[tuple[int, int, float | None, float | None]],
    max_lag: int = 8,
) -> list[dict]:
    """Calcula correlação de Pearson, n pareado, p-valor e IC95% para lag 0..8 SE."""
    epi_map = {(ano, se): float(casos) for ano, se, casos in epi_rows}
    prec_map = {(ano, se): float(prec) for ano, se, prec, _ in clima_rows if prec is not None}
    temp_map = {(ano, se): float(temp) for ano, se, _, temp in clima_rows if temp is not None}

    sorted_keys = sorted(set(epi_map.keys()) | set(prec_map.keys()) | set(temp_map.keys()))
    idx_map = {k: i for i, k in enumerate(sorted_keys)}

    results: list[dict] = []
    for lag in range(0, max_lag + 1):
        xs_prec: list[float] = []
        ys_prec: list[float] = []
        xs_temp: list[float] = []
        ys_temp: list[float] = []

        for k, epi_val in epi_map.items():
            idx = idx_map.get(k)
            if idx is None or idx - lag < 0:
                continue
            clima_k = sorted_keys[idx - lag]
            if clima_k in prec_map:
                xs_prec.append(prec_map[clima_k])
                ys_prec.append(epi_val)
            if clima_k in temp_map:
                xs_temp.append(temp_map[clima_k])
                ys_temp.append(epi_val)

        st_prec = _pearson_detail(xs_prec, ys_prec)
        st_temp = _pearson_detail(xs_temp, ys_temp)
        n_obs = max(st_prec["n"], st_temp["n"])

        results.append(
            {
                "lag_semanas": lag,
                "corr_precipitacao": st_prec["r"],
                "p_valor_precipitacao": st_prec["p_valor"],
                "ic95_precipitacao": st_prec["ic95"],
                "corr_temperatura": st_temp["r"],
                "p_valor_temperatura": st_temp["p_valor"],
                "ic95_temperatura": st_temp["ic95"],
                "n_observacoes": n_obs,
                "amostra_reduzida": n_obs < 12,
            }
        )
    return results


@app.api_route("/", methods=["GET", "HEAD"])
def root_status() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence", "docs": "/docs"}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence"}


def _fallback_summary(municipio: str, ano: int | None) -> dict:
    municipios = [
        {"codigo_ibge_7": "3304557", "codigo_ibge_6": "330455", "nome": "Rio de Janeiro", "populacao": 6731133},
        {"codigo_ibge_7": "3303302", "codigo_ibge_6": "330330", "nome": "Niterói", "populacao": 516981},
        {"codigo_ibge_7": "3301702", "codigo_ibge_6": "330170", "nome": "Duque de Caxias", "populacao": 924624},
    ]
    anos = [ano] if ano is not None else [2024, 2025]
    series = []
    for a in anos:
        for se in range(1, 13):
            casos = 12 + ((se * 3 + (a % 10)) % 25)
            series.append({
                "eixo": "dengue_sinan",
                "granularidade": "se",
                "ano": a,
                "periodo_num": se,
                "casos_brutos": casos,
                "taxa_100k": round((casos / 6731133) * 100000, 2),
            })
    return {
        "project": "EPIData Intelligence",
        "uf": "RJ",
        "total_municipios": 92,
        "populacao_total_sidra": 17264943,
        "periodo_sidra": "2026",
        "selected_municipio": municipio,
        "municipios": municipios,
        "series": series,
        "clima_semanal": [],
        "limitations": ["Dados de contingência exibidos porque o banco PostgreSQL não está conectado neste ambiente."],
    }


@app.get("/api/v1/summary")
def get_summary(
    municipio: str = Query(default="3304557"),
    ano: int | None = Query(default=None),
) -> dict:
    try:
        with psycopg.connect(DEFAULT_DB_URL, connect_timeout=3) as conn:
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


    except Exception:
        return _fallback_summary(municipio, ano)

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

# --- Segurança, Headers HTTP, WAF leve e Rotas Científicas (Itens 5, 6 e 7) ---
from urllib.parse import unquote_plus as _unquote_plus
from fastapi import Request as _FastAPIRequest
from fastapi.responses import JSONResponse as _JSONResponse
from app.api.security_and_science import router as _sec_sci_router

_SUSPICIOUS_PATTERNS = ("<script", "javascript:", "union select", "drop table", "../", "..\\")


@app.middleware("http")
async def epidata_security_middleware(request: _FastAPIRequest, call_next):
    decoded_target = _unquote_plus(f"{request.url.path}?{request.url.query}").lower()
    if any(pat in decoded_target for pat in _SUSPICIOUS_PATTERNS):
        return _JSONResponse(
            status_code=400,
            content={"detail": "Requisição bloqueada por política de segurança (WAF)."},
        )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        "connect-src 'self' http://127.0.0.1:8000 http://localhost:8000 https:;"
    )
    return response


app.include_router(_sec_sci_router)
