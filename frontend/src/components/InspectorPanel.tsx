import type { LagCorrelationItem } from "../services/api";

export interface InspectedCellData {
  kind: "cell";
  eixoKey: string;
  label: string;
  granularidade: "se" | "mes";
  periodoCode: string;
  dataRef: string;
  casos: number;
  taxaBruta: number | null;
  taxaBayes: number | null;
  deltaCasos: number | null;
  municipioNome: string;
  populacao?: number;
}

export interface InspectedLagData {
  kind: "lag";
  municipioNome: string;
  lag: LagCorrelationItem;
}

export type InspectedSelection = InspectedCellData | InspectedLagData | null;

interface InspectorPanelProps {
  selection: InspectedSelection;
  onClear: () => void;
}

const EIXO_EXPLICACAO: Record<string, { fonte: string; descricao: string; cautela: string }> = {
  dengue_sinan: {
    fonte: "DATASUS / SINAN (Notificação compulsória por Semana Epidemiológica)",
    descricao:
      "Registra casos notificados de dengue agregados por Ano e Semana Epidemiológica (Ano/SE). Permite acompanhar aceleração sazonal e comportamento recente.",
    cautela:
      "Semanas epidemiológicas mais recentes (especialmente no ano vigente) estão sujeitas a atraso de digitação e encerramento de casos.",
  },
  sih_a08: {
    fonte: "DATASUS / SIH-RD (Internações hospitalares — CID-10 A08)",
    descricao:
      "Internações registradas na rede SUS por infecções intestinais virais e outras infecções intestinais especificadas (CID-10 A08), organizadas por competência (Ano/Mês).",
    cautela:
      "Representa apenas internações na rede pública/conveniada com CID-10 A08; não equivale à incidência populacional total.",
  },
  sim_a08: {
    fonte: "DATASUS / SIM (Declarações de óbito — CID-10 A08)",
    descricao:
      "Óbitos cuja causa básica registrada é CID-10 A08, agregados por ano e mês de ocorrência. Em municípios pequenos ou recortes recentes, contagens tendem a ser baixas ou zeradas.",
    cautela:
      "Bases anuais recentes do SIM podem apresentar defasagem de publicação/fechamento oficial no repositório.",
  },
  sih_a09: {
    fonte: "DATASUS / SIH-RD (Internações hospitalares — CID-10 A09)",
    descricao:
      "Internações por diarreia e gastroenterite de origem infecciosa presumível (CID-10 A09), agregadas por Ano/Mês. Mantida separada do A08 por especificidade diagnóstica.",
    cautela:
      "Não deve ser somada indiscriminadamente ao A08 sem explicitar a diferença de codificação clínica.",
  },
  sim_a09: {
    fonte: "DATASUS / SIM (Declarações de óbito — CID-10 A09)",
    descricao:
      "Óbitos com causa básica CID-10 A09 por Ano/Mês. Útil para monitorar gravidade e mortalidade associada a quadros entéricos agudos.",
    cautela:
      "Oscilações pontuais em municípios de menor população exigem leitura contextual e suavização populacional.",
  },
};

export function InspectorPanel({ selection, onClear }: InspectorPanelProps) {
  if (!selection) {
    return (
      <div className="inspector-card inspector-empty">
        <div className="inspector-header">
          <div>
            <span className="badge">Inspetor Analítico</span>
            <h3 style={{ marginTop: 8 }}>Clique em qualquer célula da matriz ou card de defasagem</h3>
          </div>
        </div>
        <p className="section-desc" style={{ marginTop: 6 }}>
          Aqui você lê o detalhamento completo do ponto escolhido: contagem bruta (com regra de sigilo &lt;5),
          taxa bruta por 100 mil hab., taxa estabilizada por Bayesiana empírica, variação frente ao período anterior e
          significado estatístico/epidemiológico.
        </p>
      </div>
    );
  }

  if (selection.kind === "cell") {
    const meta = EIXO_EXPLICACAO[selection.eixoKey] || {
      fonte: "Base integrada EPIData",
      descricao: "Registro epidemiológico harmonizado para o município selecionado.",
      cautela: "Interpretação exploratória sujeita à completude da base.",
    };

    const suppressedDisplay = selection.casos > 0 && selection.casos < 5 ? "<5 (sigilo <5)" : String(selection.casos);
    const deltaText =
      selection.deltaCasos === null
        ? "Sem período anterior comparável"
        : selection.deltaCasos > 0
        ? `+${selection.deltaCasos} casos vs. período anterior`
        : selection.deltaCasos < 0
        ? `${selection.deltaCasos} casos vs. período anterior`
        : "Estável (0 variação vs. período anterior)";

    return (
      <div className="inspector-card">
        <div className="inspector-header">
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span className="badge">{selection.label}</span>
              <span className="badge badge-muted">{selection.periodoCode}</span>
              <span className="badge badge-muted">{selection.municipioNome}</span>
            </div>
            <h3 style={{ marginTop: 8 }}>
              Detalhamento do Ponto — {selection.label} ({selection.periodoCode})
            </h3>
            <p className="section-desc">
              Fonte: <strong>{meta.fonte}</strong> • Referência: {selection.dataRef}
            </p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClear}>
            Limpar seleção
          </button>
        </div>

        <div className="inspector-metrics">
          <div className="inspector-kpi">
            <span>Casos brutos</span>
            <strong>{suppressedDisplay}</strong>
            <small>{deltaText}</small>
          </div>
          <div className="inspector-kpi">
            <span>Taxa bruta / 100k</span>
            <strong>{selection.taxaBruta !== null ? selection.taxaBruta.toFixed(2) : "—"}</strong>
            <small>
              Pop. ref.: {selection.populacao ? selection.populacao.toLocaleString("pt-BR") : "N/D"} hab.
            </small>
          </div>
          <div className="inspector-kpi">
            <span>Taxa Bayesiana / 100k</span>
            <strong>{selection.taxaBayes !== null ? selection.taxaBayes.toFixed(2) : "—"}</strong>
            <small>Suavizada para estabilizar porte populacional</small>
          </div>
        </div>

        <div className="inspector-notes">
          <p>
            <strong>O que este dado mostra:</strong> {meta.descricao}
          </p>
          <p style={{ marginTop: 6 }}>
            <strong>Cautela metodológica:</strong> {meta.cautela}
          </p>
        </div>
      </div>
    );
  }

  const { lag, municipioNome } = selection;
  const lagLabel = lag.lag_semanas === 0 ? "0 SE (mesma semana)" : `-${lag.lag_semanas} SE (${lag.lag_semanas} semana(s) antes)`;
  const pPrecTxt = lag.p_valor_precipitacao !== null && lag.p_valor_precipitacao !== undefined ? lag.p_valor_precipitacao : "—";
  const pTempTxt = lag.p_valor_temperatura !== null && lag.p_valor_temperatura !== undefined ? lag.p_valor_temperatura : "—";
  const icTempTxt = lag.ic95_temperatura ? `[${lag.ic95_temperatura[0]}, ${lag.ic95_temperatura[1]}]` : "—";
  const icPrecTxt = lag.ic95_precipitacao ? `[${lag.ic95_precipitacao[0]}, ${lag.ic95_precipitacao[1]}]` : "—";

  return (
    <div className="inspector-card">
      <div className="inspector-header">
        <div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="badge">Defasagem Climática</span>
            <span className="badge badge-muted">{lagLabel}</span>
            <span className="badge badge-muted">{municipioNome}</span>
          </div>
          <h3 style={{ marginTop: 8 }}>Análise de Defasagem {lagLabel} — {municipioNome}</h3>
          <p className="section-desc">
            Pares semanais pareados: <strong>{lag.n_observacoes}</strong> observações{" "}
            {lag.amostra_reduzida ? "• Amostra reduzida (<12 pares)" : "• Série pareada ampla"}
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={onClear}>
          Limpar seleção
        </button>
      </div>

      <div className="inspector-metrics">
        <div className="inspector-kpi">
          <span>Precipitação (r)</span>
          <strong>{lag.corr_precipitacao ?? "—"}</strong>
          <small>
            p={pPrecTxt} • IC95% {icPrecTxt}
          </small>
        </div>
        <div className="inspector-kpi">
          <span>Temperatura (r)</span>
          <strong>{lag.corr_temperatura ?? "—"}</strong>
          <small>
            p={pTempTxt} • IC95% {icTempTxt}
          </small>
        </div>
        <div className="inspector-kpi">
          <span>Observações pareadas</span>
          <strong>{lag.n_observacoes}</strong>
          <small>Semanas com dados clima + epidemiologia</small>
        </div>
      </div>

      <div className="inspector-notes">
        <p>
          <strong>Como interpretar:</strong> Mede a associação linear de Pearson entre chuva/temperatura observada{" "}
          {lag.lag_semanas === 0 ? "na mesma semana epidemiológica" : `${lag.lag_semanas} semana(s) antes`} e os
          casos registrados.
        </p>
        <p style={{ marginTop: 6 }}>
          <strong>Limitação estatística:</strong> Séries epidemiológicas e climáticas possuem autocorrelação temporal e
          sazonalidade; um valor-p baixo ou IC95% afastado de zero indica associação exploratória, não causalidade
          isolada nem modelo preditivo oficial.
        </p>
      </div>
    </div>
  );
}
