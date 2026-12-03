import pytest
from fastapi.testclient import TestClient

try:
    from app.main import app
except ImportError:
    from main import app

client = TestClient(app)


def _find_route_path(keywords: list[str]) -> str | None:
    for route in app.routes:
        path = getattr(route, "path", "")
        if any(k in path.lower() for k in keywords) and "{" not in path:
            return path
    return None


def test_ingestion_summary_endpoint_contract():
    path = _find_route_path(["summary"])
    assert path is not None, "Rota de summary não encontrada em app.routes"
    resp = client.get(path, params={"municipio": "3304557"})
    assert resp.status_code in (200, 401, 403)
    if resp.status_code == 200:
        data = resp.json()
        assert isinstance(data, dict)
        assert "series" in data or "municipios" in data


def test_ingestion_export_endpoint_contract():
    path = _find_route_path(["export"])
    if path is None:
        pytest.skip("Rota de export sem path parameter não registrada")
    resp = client.get(path, params={"municipio": "3304557", "format": "csv"})
    assert resp.status_code in (200, 401, 403)


@pytest.mark.parametrize(
    "malicious_payload",
    [
        "3304557' OR '1'='1",
        "3304557; DROP TABLE series_epidemiologicas;--",
        "3304557 UNION SELECT username, password FROM users--",
        "<script>alert('xss')</script>",
        "../../etc/passwd",
        "0000000",
        "99999999999999999999",
    ],
)
def test_api_rejects_or_neutralizes_injection(malicious_payload: str):
    path = _find_route_path(["summary", "health"]) or "/health"
    resp = client.get(path, params={"municipio": malicious_payload})
    assert resp.status_code in (200, 400, 401, 403, 404, 422)
    assert "traceback" not in resp.text.lower()
    assert "syntax error" not in resp.text.lower()
    assert "<script>" not in resp.text.lower()
