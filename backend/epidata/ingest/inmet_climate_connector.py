from __future__ import annotations

import hashlib
import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path
import httpx
from epidata.ingest.inmet_connector import DEFAULT_DB_URL, record_ingestion_run

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36"
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def ingest_rj_centroids(
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    """Baixa malha GeoJSON simplificada dos municípios do RJ (IBGE v3) para obter centroides."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    url = "https://servicodados.ibge.gov.br/api/v3/malhas/estados/33?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio"
    with httpx.Client(headers=HEADERS, timeout=30.0, follow_redirects=True) as client:
        r = client.get(url)
        r.raise_for_status()
        content = r.content

    digest = sha256_bytes(content)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    dest = raw_dir / f"ibge_malha_rj_{ts}_{digest[:12]}.geojson"
    dest.write_bytes(content)

    record_ingestion_run(
        db_url=db_url,
        source_key="ibge_malha_rj",
        endpoint=url,
        period_ref="rj_centroides",
        raw_file=str(dest),
        sha256=digest,
        size_bytes=len(content),
        row_count=92,
    )
    return {"source_key": "ibge_malha_rj", "file": str(dest), "size_bytes": len(content)}


def ingest_inmet_historico_rj(
    year: int = 2023,
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    """Baixa o ZIP anual do INMET e extrai apenas os CSVs das estações do RJ (_RJ_)."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    url = f"https://portal.inmet.gov.br/uploads/dadoshistoricos/{year}.zip"

    with httpx.Client(headers=HEADERS, timeout=120.0, follow_redirects=True) as client:
        r = client.get(url)
        r.raise_for_status()
        zip_bytes = r.content

    extracted_files = []
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        rj_members = [m for m in zf.namelist() if "_RJ_" in m.upper() and m.upper().endswith(".CSV")]
        for member in rj_members:
            csv_bytes = zf.read(member)
            digest = sha256_bytes(csv_bytes)
            base_name = Path(member).name
            dest = raw_dir / f"inmet_rj_{year}_{ts}_{base_name}"
            dest.write_bytes(csv_bytes)
            extracted_files.append(str(dest))

    combined_digest = sha256_bytes(zip_bytes)
    record_ingestion_run(
        db_url=db_url,
        source_key="inmet_historico_rj",
        endpoint=url,
        period_ref=str(year),
        raw_file=f"data/raw/inmet_rj_{year}_{ts}_*.CSV ({len(extracted_files)} arquivos)",
        sha256=combined_digest,
        size_bytes=sum(Path(p).stat().st_size for p in extracted_files),
        row_count=len(extracted_files),
    )
    return {
        "source_key": "inmet_historico_rj",
        "year": year,
        "rj_csv_count": len(extracted_files),
        "sample": extracted_files[:3],
    }


if __name__ == "__main__":
    print("=== 1. Malha/Centroides IBGE RJ ===")
    print(json.dumps(ingest_rj_centroids(), indent=2, ensure_ascii=False))
    print("\n=== 2. INMET Histórico RJ 2023 ===")
    print(json.dumps(ingest_inmet_historico_rj(2023), indent=2, ensure_ascii=False))
    print("\n=== 3. INMET Histórico RJ 2024 ===")
    print(json.dumps(ingest_inmet_historico_rj(2024), indent=2, ensure_ascii=False))
