# EPIData Intelligence (MVP - Estado do Rio de Janeiro)

Motor de integracao, harmonizacao e analise exploratoria de dados publicos de saude e clima para o **Estado do Rio de Janeiro (92 municipios)**, apoiando vigilancia epidemiologica e pesquisa academica para **Dengue** e **proxies de Gastroenterite Viral**.

## Arquitetura do Sistema

Fontes Oficiais (IBGE, DATASUS, INMET)
  -> Ingestao auditavel (SHA-256 + ingestion_runs) em data/raw/
  -> ETL e Harmonizacao (IBGE 6d/7d, Haversine, Semana Epidemiologica)
  -> PostgreSQL (municipios_rj, populacao_sidra, estacoes_inmet_rj, clima_semanal_rj, series_epidemiologicas)
  -> FastAPI (/health, /api/v1/summary, /api/v1/export)
  -> Frontend React + TypeScript + Vite

## Fontes de Dados e Metodologia

- IBGE / SIDRA (Tabela 6579): Malha municipal oficial dos 92 municipios do RJ, centroides e populacao residente para taxas por 100.000 habitantes.
- DATASUS / SINAN (Dengue 2023-2024): Casos notificados agregados por municipio de residencia e Semana Epidemiologica (dengue_sinan).
- DATASUS / SIH e SIM (2023): Internacoes e obitos analisados separando CID-10 A08 e CID-10 A09.
- INMET (Dados Historicos RJ 2023-2024): Series horarias das estacoes do RJ associadas por distancia Haversine e agregadas por Semana Epidemiologica com correlacao defasada (lag 0-8 semanas).

## Governanca e Limites Explicitos

- Uso analitico: Apoio a pesquisa e vigilancia; nao emite alerta oficial de surto nem realiza diagnostico.
- Proxies sindromicos: A08 e A09 permanecem separados em toda a pipeline.
- Privacidade: Exportacoes (/api/v1/export em CSV e JSON) suprimem contagens menores que 5 registros (<5).

## Execucao Local e Docker Compose

docker compose up --build -d
