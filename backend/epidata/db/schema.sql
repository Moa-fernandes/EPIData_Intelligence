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

CREATE TABLE IF NOT EXISTS estacoes_inmet_rj (
    codigo_estacao VARCHAR(16) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    situacao VARCHAR(32),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    altitude DOUBLE PRECISION,
    codigo_ibge_7 CHAR(7) REFERENCES municipios_rj(codigo_ibge_7),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS series_epidemiologicas (
    id BIGSERIAL PRIMARY KEY,
    codigo_ibge_7 CHAR(7) NOT NULL REFERENCES municipios_rj(codigo_ibge_7),
    eixo VARCHAR(32) NOT NULL,          -- 'dengue_sinan', 'sih_a08', 'sih_a09', 'sim_a08', 'sim_a09', 'sim_dengue'
    granularidade VARCHAR(16) NOT NULL, -- 'se' (semana epidemiológica) ou 'mes'
    ano INTEGER NOT NULL,
    periodo_num INTEGER NOT NULL,       -- número da SE (1..53) ou mês (1..12)
    casos_brutos INTEGER NOT NULL,
    populacao_ref BIGINT,
    taxa_100k DOUBLE PRECISION,
    run_id INTEGER REFERENCES ingestion_runs(run_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (codigo_ibge_7, eixo, granularidade, ano, periodo_num)
);

CREATE INDEX IF NOT EXISTS idx_series_epi_mun_eixo
    ON series_epidemiologicas (codigo_ibge_7, eixo, ano, periodo_num);

ALTER TABLE municipios_rj
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS clima_semanal_rj (
    id BIGSERIAL PRIMARY KEY,
    codigo_ibge_7 CHAR(7) NOT NULL REFERENCES municipios_rj(codigo_ibge_7),
    codigo_estacao VARCHAR(16) NOT NULL,
    distancia_km DOUBLE PRECISION,
    ano INTEGER NOT NULL,
    semana_epi INTEGER NOT NULL,
    precipitacao_mm DOUBLE PRECISION,
    temp_media_c DOUBLE PRECISION,
    umidade_media_pct DOUBLE PRECISION,
    dias_validos INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (codigo_ibge_7, ano, semana_epi)
);

CREATE INDEX IF NOT EXISTS idx_clima_semanal_mun_ano_se
    ON clima_semanal_rj (codigo_ibge_7, ano, semana_epi);

ALTER TABLE municipios_rj
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS clima_semanal_rj (
    id BIGSERIAL PRIMARY KEY,
    codigo_ibge_7 CHAR(7) NOT NULL REFERENCES municipios_rj(codigo_ibge_7),
    codigo_estacao VARCHAR(16) NOT NULL,
    distancia_km DOUBLE PRECISION,
    ano INTEGER NOT NULL,
    semana_epi INTEGER NOT NULL,
    precipitacao_mm DOUBLE PRECISION,
    temp_media_c DOUBLE PRECISION,
    umidade_media_pct DOUBLE PRECISION,
    dias_validos INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (codigo_ibge_7, ano, semana_epi)
);

CREATE INDEX IF NOT EXISTS idx_clima_semanal_mun_ano_se
    ON clima_semanal_rj (codigo_ibge_7, ano, semana_epi);
