from __future__ import annotations

import json
from datetime import datetime, timezone
import requests


def check_ibge_municipios_rj() -> dict:
    url = "https://servicodados.ibge.gov.br/api/v1/localidades/estados/33/municipios"
    resp = requests.get(url, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    sample = data[0] if data else {}
    return {
        "status": "verificado",
        "url": url,
        "total_municipios_rj": len(data),
        "sample_7_digits": str(sample.get("id")),
        "sample_6_digits": str(sample.get("id"))[:6],
        "sample_nome": sample.get("nome"),
    }


def check_ibge_sidra_populacao() -> dict:
    # Tabela 6579 (Estimativas de População) - N6 (Municípios) do estado 33 (RJ), último período disponível
    url = "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/last%201"
    resp = requests.get(url, timeout=25)
    resp.raise_for_status()
    data = resp.json()
    # Primeira linha é cabeçalho no SIDRA
    records = data[1:] if len(data) > 1 else []
    return {
        "status": "verificado",
        "url": url,
        "registros_retornados": len(records),
        "periodo": records[0].get("D3N") if records else None,
        "exemplo_municipio": records[0].get("D1N") if records else None,
        "exemplo_populacao": records[0].get("V") if records else None,
    }


def check_inmet_estacoes() -> dict:
    url = "https://apitempo.inmet.gov.br/estacoes/T"
    try:
        resp = requests.get(url, timeout=20, headers={"User-Agent": "EPIData-Intelligence/0.1"})
        resp.raise_for_status()
        estacoes = resp.json()
        rj = [e for e in estacoes if e.get("SG_ESTADO") == "RJ"]
        return {
            "status": "verificado",
            "url": url,
            "total_estacoes_rj": len(rj),
            "exemplo": rj[0].get("DC_NOME") if rj else None,
        }
    except Exception as exc:
        return {
            "status": "requer_alternativa_ou_ajuste",
            "url": url,
            "erro": str(exc),
        }


def check_datasus_opendatasus() -> dict:
    url = "https://opendatasus.saude.gov.br/api/3/action/package_search?q=dengue"
    try:
        resp = requests.get(url, timeout=20)
        resp.raise_for_status()
        payload = resp.json()
        results = payload.get("result", {}).get("results", [])
        return {
            "status": "verificado",
            "url": url,
            "datasets_encontrados": len(results),
            "titulos_exemplo": [r.get("title") for r in results[:3]],
        }
    except Exception as exc:
        return {
            "status": "requer_verificacao_ftp_ou_pysus",
            "url": url,
            "erro": str(exc),
        }


def main() -> None:
    report = {
        "executed_at_utc": datetime.now(timezone.utc).isoformat(),
        "sources": {
            "ibge_localidades_rj": check_ibge_municipios_rj(),
            "ibge_sidra_populacao": check_ibge_sidra_populacao(),
            "inmet_estacoes": check_inmet_estacoes(),
            "opendatasus_dengue": check_datasus_opendatasus(),
        },
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
