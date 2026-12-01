CREATE TABLE IF NOT EXISTS ingestion_runs (
    run_id SERIAL PRIMARY KEY,
    source_key VARCHAR(64) NOT NULL,
    endpoint TEXT NOT NULL,
    period_ref VARCHAR(32),
    raw_file TEXT NOT NULL,
    sha256 CHAR(64) NOT NULL,
    size_bytes BIGINT NOT NULL,
    row_count INTEGER,
    status VARCHAR(32) NOT NULL DEFAULT 'success',
    error_message TEXT,
    extracted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingestion_runs_source_extracted
    ON ingestion_runs (source_key, extracted_at DESC);

CREATE TABLE IF NOT EXISTS municipios_rj (
    codigo_ibge_7 CHAR(7) PRIMARY KEY,
    codigo_ibge_6 CHAR(6) NOT NULL,
    nome VARCHAR(120) NOT NULL,
    uf CHAR(2) NOT NULL DEFAULT 'RJ',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS populacao_sidra (
    codigo_ibge_7 CHAR(7) NOT NULL REFERENCES municipios_rj(codigo_ibge_7),
    ano VARCHAR(16) NOT NULL,
    populacao BIGINT NOT NULL,
    fonte_tabela VARCHAR(32) NOT NULL DEFAULT '6579',
    extracted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (codigo_ibge_7, ano, fonte_tabela)
);
