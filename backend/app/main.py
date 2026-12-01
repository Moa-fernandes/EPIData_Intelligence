from fastapi import FastAPI

app = FastAPI(
    title="EPIData Intelligence API",
    version="0.1.0-mvp",
    description="API de apoio à vigilância epidemiológica e pesquisa (Dengue e Gastroenterite - RJ).",
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "epidata-intelligence"}