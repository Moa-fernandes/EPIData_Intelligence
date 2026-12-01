from fastapi.testclient import TestClient
from app.main import app, _compute_lag_correlations, _suppress_small_cell

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "epidata-intelligence"}


def test_summary_rj_and_climate_lag():
    res = client.get("/api/v1/summary", params={"municipio": "3304557"})
    assert res.status_code == 200
    body = res.json()

    assert body["uf"] == "RJ"
    assert body["total_municipios"] == 92
    assert len(body["municipios"]) == 92
    assert body["selected_municipio"] == "3304557"

    eixos_presentes = {s["eixo"] for s in body.get("series", [])}
    assert "dengue_sinan" in eixos_presentes
    # A08 e A09 devem permanecer separados (nunca fundidos num único eixo)
    assert "a08_a09" not in eixos_presentes

    assert len(body.get("clima_semanal", [])) > 0
    lags = body.get("lag_correlations", [])
    assert len(lags) == 9
    assert [item["lag_semanas"] for item in lags] == list(range(0, 9))


def test_small_cell_suppression_unit_and_export():
    assert _suppress_small_cell(4, 12.34) == ("<5", None)
    assert _suppress_small_cell(5, 12.34) == (5, 12.34)

    res_json = client.get("/api/v1/export", params={"municipio": "3304557", "fmt": "json"})
    assert res_json.status_code == 200
    payload = res_json.json()
    assert payload["supressao_aplicada"] == "< 5 casos"
    for row in payload["dados"]:
        if isinstance(row["casos"], int):
            assert row["casos"] >= 5
        else:
            assert row["casos"] == "<5"
            assert row["taxa_100k"] is None

    res_csv = client.get("/api/v1/export", params={"municipio": "3304557", "fmt": "csv"})
    assert res_csv.status_code == 200
    assert "text/csv" in res_csv.headers["content-type"]
    assert "codigo_ibge_7,eixo,granularidade,ano,periodo_num,casos,taxa_100k" in res_csv.text


def test_lag_correlation_math():
    epi = [(2023, se, se * 10) for se in range(1, 13)]
    clima = [(2023, se, float(se * 5), float(20 + se * 0.5)) for se in range(1, 13)]
    lags = _compute_lag_correlations(epi, clima, max_lag=4)
    assert len(lags) == 5
    assert lags[0]["corr_precipitacao"] == 1.0
    assert lags[0]["corr_temperatura"] == 1.0
