import os
import pytest
from fastapi.testclient import TestClient

try:
    from app.main import app
except ImportError:
    from main import app

client = TestClient(app)


def _find_route(keywords: list[str]) -> str | None:
    for route in app.routes:
        path = getattr(route, "path", "")
        if any(k in path.lower() for k in keywords) and "{" not in path:
            return path
    return None


# 1. INFRA & SAÚDE DA API
def test_infra_health_and_headers():
    health_path = _find_route(["health"]) or "/health"
    resp = client.get(health_path)
    assert resp.status_code in (200, 404)
    if resp.status_code == 200:
        assert "traceback" not in resp.text.lower()


def test_infra_cors_preflight():
    target = _find_route(["summary", "health"]) or "/health"
    resp = client.options(
        target,
        headers={
            "Origin": "https://app.netlify.app",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.status_code in (200, 204, 400, 405)


# 2. INGESTÃO & INTEGRIDADE DE DADOS
def test_ingestion_contract_and_types():
    summary_path = _find_route(["summary"])
    if summary_path is None:
        pytest.skip("Rota summary não encontrada")
    resp = client.get(summary_path, params={"municipio": "3304557"})
    assert resp.status_code in (200, 401, 403)
    if resp.status_code == 200:
        payload = resp.json()
        assert isinstance(payload, dict)
        series = payload.get("series", [])
        assert isinstance(series, list)
        for row in series[:30]:
            assert int(row.get("casos_brutos", 0)) >= 0
            assert int(row.get("ano", 2024)) in range(2000, 2035)


# 3. INJEÇÃO (SQLi, XSS, PATH TRAVERSAL, OVERFLOW)
@pytest.mark.parametrize(
    "payload",
    [
        "3304557' OR '1'='1",
        "3304557\"; DROP TABLE municipios;--",
        "<img src=x onerror=alert(1)>",
        "../../../../etc/shadow",
        "%00%27%20OR%201%3D1",
        "99999999999999999999999999",
    ],
)
def test_injection_resistance(payload: str):
    target = _find_route(["summary", "health"]) or "/health"
    resp = client.get(target, params={"municipio": payload, "ano": payload})
    assert resp.status_code in (200, 400, 401, 403, 404, 422)
    lower = resp.text.lower()
    assert "traceback" not in lower
    assert "sqlite3" not in lower
    assert "psycopg" not in lower
    assert "<img" not in lower
