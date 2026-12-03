from fastapi.testclient import TestClient
from app.main import app
from epidata.analysis.advanced_analytics import (
    compute_lag_0_8_inference,
    pearson_with_ci,
    rank_municipal_triage,
    run_sensitivity_and_baseline,
)
from epidata.quality.audit import run_data_quality_audit

client = TestClient(app)


def test_login_admin_and_security_headers():
    res = client.post("/api/v1/auth/login", json={"username": "AdminMoa", "password": "Moamoamoa123@"})
    assert res.status_code == 200
    body = res.json()
    assert body["role"] == "admin"
    assert "access_token" in body
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert "Content-Security-Policy" in res.headers


def test_waf_blocks_malicious_query():
    res = client.get("/api/v1/summary?municipio=3304557&q=<script>alert(1)</script>")
    assert res.status_code == 400


def test_pearson_ci_and_lags_0_8():
    x = [10.0, 20.0, 30.0, 40.0, 50.0, 60.0]
    y = [12.0, 22.0, 29.0, 42.0, 49.0, 61.0]
    out = pearson_with_ci(x, y)
    assert out["n"] == 6
    assert out["r"] is not None and out["r"] > 0.98
    assert out["ic95_inferior"] is not None and out["ic95_superior"] is not None

    casos = [{"ano": 2024, "periodo_num": i, "casos_brutos": i * 10} for i in range(1, 12)]
    clima = [{"ano": 2024, "semana_epi": i, "precipitacao_mm": i * 5.0, "temp_media_c": 25.0 + i * 0.2} for i in range(1, 12)]
    lags = compute_lag_0_8_inference(casos, clima)
    assert len(lags) == 9


def test_sensitivity_audit_and_triage():
    series = [
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2024, "periodo_num": 1, "casos_brutos": 500},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2024, "periodo_num": 2, "casos_brutos": 600},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2025, "periodo_num": 1, "casos_brutos": 80},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2025, "periodo_num": 2, "casos_brutos": 90},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2025, "periodo_num": 3, "casos_brutos": 100},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2025, "periodo_num": 4, "casos_brutos": 110},
        {"eixo": "dengue_sinan", "granularidade": "se", "ano": 2025, "periodo_num": 5, "casos_brutos": 120},
    ]
    sens = run_sensitivity_and_baseline(series)
    assert sens["media_casos_com_2024"] > sens["media_casos_sem_2024"]

    audit = run_data_quality_audit({"series": series, "clima_semanal": []})
    assert audit["duplicidades_chave"] == 0

    triage = rank_municipal_triage([
        {"codigo_ibge_7": "3304557", "nome": "Rio de Janeiro", "populacao": 6211223, "series": series},
        {"codigo_ibge_7": "3303302", "nome": "Niterói", "populacao": 481749, "series": series},
    ])
    assert len(triage) == 2
    assert triage[0]["rank"] == 1
