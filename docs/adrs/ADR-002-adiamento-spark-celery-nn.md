# ADR-002: Adiamento de Apache Spark, Celery/Redis e Redes Neurais no MVP

- **Status:** Aceita
- **Contexto:** O escopo inicial cobre dengue e gastroenterite (proxies A08/A09) no Estado do Rio de Janeiro, com baselines estatísticos e XGBoost antes de modelos complexos.
- **Decisão:** Adiar **Spark** (só se o volume exigir), **Celery + Redis** (avaliar no Passo 12 apenas se execuções ultrapassarem alguns minutos) e **redes neurais profundas** (`M2` fora do MVP sem justificativa de dados e ganho consistente sobre `B1` e `M1`).
- **Consequências:** Reduz complexidade operacional inicial e mantém o foco na reprodutibilidade, validação walk-forward e comparação justa contra baselines.