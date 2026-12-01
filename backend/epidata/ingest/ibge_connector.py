from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import requests

MUNICIPIOS_RJ_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/estados/33/municipios"
SIDRA_POP_URL = "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/last%201"


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def fetch_and_store_raw(
    source_key: str,
    url: str,
    raw_dir: Path,
    manifest_path: Path,
) -> dict:
    raw_dir.mkdir(parents=True, exist_ok=True)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)

    resp = requests.get(url, timeout=30)
    resp.raise_for_status()
    raw_bytes = resp.content
    digest = sha256_bytes(raw_bytes)

    timestamp_tag = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    filename = f"{source_key}_{timestamp_tag}_{digest[:12]}.json"
    filepath = raw_dir / filename

    # Política de imutabilidade na camada raw: não sobrescreve se já existir
    if not filepath.exists():
        filepath.write_bytes(raw_bytes)

    entry = {
        "source_key": source_key,
        "url": url,
        "extracted_at_utc": datetime.now(timezone.utc).isoformat(),
        "raw_file": str(filepath),
        "sha256": digest,
        "size_bytes": len(raw_bytes),
    }

    manifest: list[dict] = []
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest.append(entry)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    return entry


def run_ibge_ingestion(
    raw_dir: Path = Path("data/raw"),
    manifest_path: Path = Path("data/raw/manifest_ibge.json"),
) -> dict:
    mun_entry = fetch_and_store_raw("ibge_municipios_rj", MUNICIPIOS_RJ_URL, raw_dir, manifest_path)
    pop_entry = fetch_and_store_raw("ibge_sidra_pop_rj", SIDRA_POP_URL, raw_dir, manifest_path)
    return {"ibge_municipios_rj": mun_entry, "ibge_sidra_pop_rj": pop_entry}


if __name__ == "__main__":
    result = run_ibge_ingestion()
    print(json.dumps(result, indent=2, ensure_ascii=False))
