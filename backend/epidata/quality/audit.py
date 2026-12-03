from typing import Any, Dict, List


def run_data_quality_audit(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Audita completude, duplicidades de chave e cobertura por eixo no pacote analítico."""
    series: List[Dict[str, Any]] = payload.get("series") or []
    clima: List[Dict[str, Any]] = payload.get("clima_semanal") or []

    seen_keys = set()
    duplicates = 0
    missing_counts = {"casos_brutos": 0, "ano": 0, "periodo_num": 0}
    by_axis: Dict[str, int] = {}

    for row in series:
        eixo = str(row.get("eixo", "desconhecido"))
        by_axis[eixo] = by_axis.get(eixo, 0) + 1
        key = (eixo, row.get("granularidade"), row.get("ano"), row.get("periodo_num"))
        if key in seen_keys:
            duplicates += 1
        else:
            seen_keys.add(key)

        if row.get("casos_brutos") is None:
            missing_counts["casos_brutos"] += 1
        if row.get("ano") is None:
            missing_counts["ano"] += 1
        if row.get("periodo_num") is None:
            missing_counts["periodo_num"] += 1

    clima_missing_precip = sum(1 for c in clima if c.get("precipitacao_mm") is None)
    clima_missing_temp = sum(1 for c in clima if c.get("temp_media_c") is None)

    return {
        "total_registros_series": len(series),
        "total_observacoes_clima": len(clima),
        "duplicidades_chave": duplicates,
        "ausencias_series": missing_counts,
        "ausencias_clima": {
            "precipitacao_mm": clima_missing_precip,
            "temp_media_c": clima_missing_temp,
        },
        "contagem_por_eixo": by_axis,
        "status_qualidade": "aprovado_com_ressalvas" if (duplicates > 0 or clima_missing_precip > 0) else "aprovado",
    }
