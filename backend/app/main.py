from __future__ import annotations

import json
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="EPIData Intelligence API",
    version="0.1.0-mvp",
    description="API de apoio à vigilância epidemiológica e pesquisa (Dengue e Gastroenterite - RJ).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

RAW_DIR = Path(__file__).resolve().parents[2] / "data" / "raw"


def _latest_raw(prefix: str) -> list[dict] | None:
    if not RAW_DIR.exists():
        return None
    matches = sorted(RAW_DIR.glob(f"{prefix}_*.json"))
    if not matches:
        return None
    return json.loads(matches[-1].read_text(encoding="utf-8"))


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence"}


@app.get("/api/v1/summary")
def get_summary() -> dict:
    mun_data = _latest_raw("ibge_municipios_rj") or []
    sidra_data = _latest_raw("ibge_sidra_pop_rj") or []
    sidra_rows = sidra_data[1:] if len(sidra_data) > 1 else []

    total_pop = 0
    for row in sidra_rows:
        val = row.get("V", "")
        if str(val).isdigit():
            total_pop += int(val)

    municipios = [
        {
            "codigo_ibge_7": str(m.get("id")),
            "codigo_ibge_6": str(m.get("id"))[:6],
            "nome": m.get("nome"),
        }
        for m in mun_data
    ]

    return {
        "project": "EPIData Intelligence",
        "uf": "RJ",
        "total_municipios": len(municipios),
        "populacao_total_sidra": total_pop,
        "periodo_sidra": sidra_rows[0].get("D3N") if sidra_rows else "N/A",
        "municipios": municipios,
        "limitations": [
            "Ferramenta de apoio à pesquisa e vigilância; não emite alerta oficial de surto.",
            "Gastroenterite viral no MVP é observada via proxies SIH/SIM (CID-10 A08 e A09 separados).",
            "Semanas recentes podem apresentar atraso de notificação.",
        ],
    }
