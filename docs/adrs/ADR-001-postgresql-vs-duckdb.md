# ADR-001: Separação entre PostgreSQL e Parquet + DuckDB

- **Status:** Aceita
- **Contexto:** O EPIData Intelligence lida com metadados transacionais (execuções, manifestos de arquivos, hashes, status) e consultas analíticas sobre séries temporais e tabelas agregadas por município/período.
- **Decisão:** Utilizar **PostgreSQL** para metadados, manifestos, controle de execuções (`run_id`) e resultados resumidos, e **Parquet + DuckDB** para a camada analítica local/embutida.
- **Consequências:** Evita sobrecarregar o banco transacional com varreduras analíticas colunares e dispensa infraestrutura distribuída complexa no MVP.