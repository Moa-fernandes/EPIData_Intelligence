from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_summary_default_and_municipio():
    res = client.get("/api/v1/summary", params={"municipio": "3304557"})
    assert res.status_code == 200
    body = res.json()
    assert body["uf"] == "RJ"
    assert body["total_municipios"] == 92
    assert body["selected_municipio"] == "3304557"
    assert isinstance(body.get("series"), list)
