# Inventário Preliminar de Fontes — Passo 3 (EPIData Intelligence)

- **Data da verificação:** 2026-12-01
- **Recorte:** Estado do Rio de Janeiro (`UF = RJ`, código IBGE `33`, 92 municípios)

## Achados da verificação automatizada (`check_sources.py`)
- **IBGE Localidades (`verificado`):** API respondeu com 92 municípios do RJ e conversão direta de código de 7 para 6 dígitos.
- **IBGE SIDRA Tabela 6579 (`verificado`):** API respondeu com 92 registros municipais do RJ (último período retornado: `2026`).
- **INMET Estações (`verificado`):** Endpoint retornou 25 estações vinculadas ao `RJ`.
- **OpenDataSUS API CKAN (`sem_resposta_json_direta`):** Retornou corpo não-JSON (`Expecting value: line 1 column 1`), exigindo acesso direto via FTP do DATASUS / `pyreaddbc` ou `pysus` para SINAN, SIM e SIH/SUS.
