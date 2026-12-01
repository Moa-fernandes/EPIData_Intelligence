# Protocolo Científico v0.1 — EPIData Intelligence

- **Projeto:** EPIData Intelligence
- **Proponente:** Moacir Fernandes
- **Instituição de interesse:** Fundação Oswaldo Cruz (Fiocruz)
- **Recorte territorial:** Estado do Rio de Janeiro (municípios — código IBGE de 7 dígitos)
- **Período inicial proposto:** 2010 a 2025 (a confirmar conforme disponibilidade e cobertura das fontes)
- **Unidade de análise:** Município e semana epidemiológica (dengue e covariáveis semanais); município e mês calendário (internações e óbitos por gastroenterite viral)

## 1. Definições de caso e proxies
- **Dengue:** Casos notificados no SINAN Dengue (CID-10 A90 e A91), com atenção à data de início de sintomas, atraso de notificação nas semanas recentes e distinção entre notificação e incidência real.
- **Gastroenterite viral (proxies):** Não é, em regra, objeto de notificação individual compulsória no SINAN (a confirmar na lista vigente). Observada por internações hospitalares (SIH/SUS) e óbitos (SIM) com causa básica/diagnóstico em **CID-10 A08** (infecções intestinais virais) e **CID-10 A09** (diarreia e gastroenterite de origem infecciosa presumível).
  - **Regra de análise:** A08 e A09 são analisados separadamente; `A08 + A09` é utilizado apenas como indicador amplo, dado que A09 mistura causas bacterianas, parasitárias e não especificadas.

## 2. Perguntas científicas e métodos de referência
1. **Dengue — Tendência:** Quais municípios apresentam aumento persistente de casos ao longo dos anos? (*Casos por 100 mil hab. anual; GLM binomial negativo com tendência e offset populacional*).
2. **Dengue — Sazonalidade:** O período de pico mudou entre os anos analisados? (*Casos semanais por 100 mil hab.; decomposição sazonal e harmônicos de Fourier*).
3. **Dengue — Anomalias:** Quais semanas e municípios apresentam excesso de casos acima do esperado? (*Casos semanais; Farrington melhorado e EARS como referência, com revisão humana obrigatória*).
4. **Dengue — Previsão:** Qual o desempenho de previsão de 4 semanas à frente comparado aos baselines? (*Casos semanais estaduais e municipais; validação walk-forward com últimas 52 semanas reservadas como teste; baselines B0 seasonal naive, B1 GLM binomial negativo com Fourier de 2 ordens e B2 ETS/SARIMA vs. M1 XGBoost com defasagens de 1 a 8 semanas*).
5. **Gastroenterite — Sazonalidade:** Há pico sazonal consistente nas internações por A08 e A09? (*Internações mensais por 100 mil hab.; decomposição sazonal e GLM com harmônicos*).
6. **Gastroenterite — Perfil:** Como se distribuem internações e óbitos por faixa etária e município? (*Taxas por faixa etária quando disponível; estatística descritiva com intervalos de confiança*).
7. **Clima e desfechos:** Há associação entre temperatura e precipitação defasadas (0 a 8 semanas) e casos de dengue? (*Correlação cruzada e GLM com defasagens; análise exploratória, sem inferência causal*).

## 3. Limitações e governança essenciais
- Ferramenta de apoio à pesquisa e vigilância; não realiza diagnóstico clínico nem emite alerta oficial de surto.
- Apenas dados públicos agregados por município/período no MVP; supressão de células pequenas (limiar inicial proposto: `< 5` casos, a validar com a instituição parceira).
