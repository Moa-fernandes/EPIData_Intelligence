import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Dict


def build_methodological_report(
    municipio_code: str,
    summary_payload: Dict[str, Any],
    analytics_payload: Dict[str, Any],
    audit_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """Gera relatório metodológico reproduzível com hash de integridade, fontes e limitações."""
    canonical_body = json.dumps(
        {
            "municipio": municipio_code,
            "analytics": analytics_payload,
            "audit": audit_payload,
        },
        sort_keys=True,
        ensure_ascii=False,
    ).encode("utf-8")
    digest_sha256 = hashlib.sha256(canonical_body).hexdigest()

    return {
        "titulo": "Relatório Metodológico e de Vigilância — EPIData Intelligence (RJ)",
        "gerado_em_utc": datetime.now(timezone.utc).isoformat(),
        "autor": "Moacir Fernandes",
        "escopo_institucional": "Protótipo de pesquisa epidemiológica e vigilância (dados públicos agregados; interlocução exploratória Fiocruz)",
        "municipio_analisado": municipio_code,
        "hash_integridade_sha256": digest_sha256,
        "fontes_e_cobertura": {
            "uf": summary_payload.get("uf", "RJ"),
            "total_municipios": summary_payload.get("total_municipios", 92),
            "periodo_sidra": summary_payload.get("periodo_sidra", "2023-2026"),
        },
        "auditoria_qualidade": audit_payload,
        "analise_estatistica_e_sensibilidade": analytics_payload,
        "limitacoes_metodologicas": summary_payload.get("limitations")
        or [
            "Notificações não equivalem diretamente à incidência real; atrasos de digitação e subnotificação podem ocorrer.",
            "Correlação defasada (0–8 SE) não estabelece causalidade direta.",
            "Registros de pequena contagem (<5) são suprimidos nas exportações agregadas por governança e sigilo.",
        ],
    }
