import { useEffect, useMemo, useState } from "react";
import { fetchSummary, getExportUrl, type SummaryResponse } from "../services/api";
import { TopBar } from "../components/TopBar";
import { HeroBanner } from "../components/HeroBanner";
import { HeatmapMatrix } from "../components/HeatmapMatrix";

const EIXOS = [
  {
    id: "dengue_se",
    label: "Dengue (SINAN)",
    detail: "Série Semanal",
    description: "Notificações confirmadas/suspeitas por Semana Epidemiológica.",
  },
  {
    id: "a08_proxy",
    label: "Gastroenterite CID A08",
    detail: "Proxy Viral",
    description: "Infecções intestinais virais especificadas (SIH/SIM).",
  },
  {
    id: "a09_proxy",
    label: "Diarreia / GE CID A09",
    detail: "Proxy Amplo",
    description: "Diarreia e gastroenterite de origem infecciosa presumível.",
  },
  {
    id: "clima_lag",
    label: "Clima Defasado (INMET)",
    detail: "0–8 Semanas",
    description: "Correlação defasada de chuva e temperatura sobre os casos.",
  },
];

export function DashboardPage() {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [selectedMunicipio, setSelectedMunicipio] = useState<string>("3304557");
  const [selectedEixo, setSelectedEixo] = useState<string>("dengue_se");
  const [janela, setJanela] = useState<string>("28d");
  const [anoFiltro, setAnoFiltro] = useState<string>("all");
  const [metricMode, setMetricMode] = useState<"casos" | "taxa">("casos");
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSummary(selectedMunicipio)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setError(null);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(`API offline ou inacessível (${err.message})`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedMunicipio]);

  const filteredMunicipios = useMemo(() => {
    if (!summary?.municipios) return [];
    const q = search.trim().toLowerCase();
    if (!q) return summary.municipios;
    return summary.municipios.filter(
      (m) => m.nome.toLowerCase().includes(q) || m.codigo_ibge_7.includes(q)
    );
  }, [summary, search]);

  const activeMunObj = useMemo(() => {
    return (
      summary?.municipios.find((m) => m.codigo_ibge_7 === selectedMunicipio) ||
      summary?.municipios[0] || {
        codigo_ibge_7: "3304557",
        codigo_ibge_6: "330455",
        nome: "Rio de Janeiro",
      }
    );
  }, [summary, selectedMunicipio]);

  const activeEixoObj = useMemo(() => {
    return EIXOS.find((e) => e.id === selectedEixo) || EIXOS[0];
  }, [selectedEixo]);

  const latestClima = useMemo(() => {
    const arr = summary?.clima_semanal || [];
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }, [summary]);

  const peakLag = useMemo(() => {
    const lags = summary?.lag_correlations || [];
    let bestLag: number | null = null;
    let bestScore = -1;
    for (const item of lags) {
      const cPrec = item.corr_precipitacao !== null ? Math.abs(item.corr_precipitacao) : 0;
      const cTemp = item.corr_temperatura !== null ? Math.abs(item.corr_temperatura) : 0;
      const score = Math.max(cPrec, cTemp);
      if (score > bestScore && score > 0) {
        bestScore = score;
        bestLag = item.lag_semanas;
      }
    }
    return bestLag;
  }, [summary]);

  return (
    <div className="app-shell">
      <TopBar
        municipios={filteredMunicipios.length > 0 ? filteredMunicipios : summary?.municipios || []}
        selectedMunicipio={selectedMunicipio}
        onSelectMunicipio={setSelectedMunicipio}
        janela={janela}
        onSelectJanela={setJanela}
        anoFiltro={anoFiltro}
        onSelectAno={setAnoFiltro}
        metricMode={metricMode}
        onSelectMetricMode={setMetricMode}
        search={search}
        onSearchChange={setSearch}
      />

      <HeroBanner municipio={activeMunObj} />

      {error && (
        <div className="status-banner status-warn" role="alert">
          <span>{error} — Verifique se o FastAPI está rodando na porta 8000.</span>
        </div>
      )}

      {!error && loading && (
        <div className="status-banner status-sync">
          <span>Atualizando séries epidemiológicas, população SIDRA e clima INMET para {activeMunObj.nome}...</span>
        </div>
      )}

      <main className="grid-main">
        <aside className="panel">
          <div className="section-header">
            <div>
              <h3>Eixos Analíticos</h3>
              <p className="section-desc">Escolha o indicador para destacar na análise</p>
            </div>
          </div>

          {EIXOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`axis-btn ${selectedEixo === item.id ? "active" : ""}`}
              onClick={() => setSelectedEixo(item.id)}
              title={item.description}
            >
              <div>
                <div className="axis-title">{item.label}</div>
                <div className="axis-sub">{item.description}</div>
              </div>
              <span className="axis-tag">{item.detail}</span>
            </button>
          ))}

          <div style={{ marginTop: 18 }}>
            <div className="section-header">
              <div>
                <h3>Municípios do RJ ({filteredMunicipios.length})</h3>
                <p className="section-desc">Clique para trocar o município em foco</p>
              </div>
            </div>
            <div className="mun-scroll">
              {filteredMunicipios.length === 0 ? (
                <div style={{ padding: 14, color: "#94a3b8", textAlign: "center" }}>
                  Nenhum município encontrado para "{search}".
                </div>
              ) : (
                filteredMunicipios.map((m) => (
                  <div
                    key={m.codigo_ibge_7}
                    onClick={() => setSelectedMunicipio(m.codigo_ibge_7)}
                    className={`mun-row ${m.codigo_ibge_7 === selectedMunicipio ? "selected" : ""}`}
                  >
                    <span>{m.nome}</span>
                    <span className="mun-code">{m.codigo_ibge_7}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="section-header">
              <div>
                <h3>Exportação de Dados</h3>
                <p className="section-desc">Contagens &lt; 5 suprimidas por privacidade</p>
              </div>
            </div>
            <div className="export-actions">
              <a
                className="btn-export"
                href={getExportUrl(selectedMunicipio, "csv")}
                target="_blank"
                rel="noreferrer"
              >
                Baixar CSV (&lt;5 oculto)
              </a>
              <a
                className="btn-export"
                href={getExportUrl(selectedMunicipio, "json")}
                target="_blank"
                rel="noreferrer"
              >
                Baixar JSON
              </a>
            </div>
          </div>
        </aside>

        <section className="panel">
          <div className="kpi-row">
            <div className="kpi-card">
              <div className="kpi-label">Cobertura Estadual</div>
              <div className="kpi-value">{summary?.total_municipios ?? 92} municípios</div>
              <div className="kpi-sub">Malha oficial IBGE • Estado do RJ</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">População de Referência</div>
              <div className="kpi-value">
                {(activeMunObj.populacao ?? summary?.populacao_total_sidra ?? 0).toLocaleString("pt-BR")}
              </div>
              <div className="kpi-sub">IBGE SIDRA ({summary?.periodo_sidra ?? "2026"})</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Recorte Temporal</div>
              <div className="kpi-value" style={{ fontSize: "1.08rem" }}>
                {anoFiltro === "all" ? "2023–2024" : anoFiltro} • {janela}
              </div>
              <div className="kpi-sub">Visualização em {metricMode === "casos" ? "casos" : "taxa /100k"}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eixo em Destaque</div>
              <div className="kpi-value" style={{ fontSize: "1.05rem" }}>{activeEixoObj.label}</div>
              <div className="kpi-sub">{activeEixoObj.detail}</div>
            </div>
          </div>

          <HeatmapMatrix
            municipioNome={activeMunObj.nome}
            selectedEixo={selectedEixo}
            janela={janela}
            anoFiltro={anoFiltro}
            metricMode={metricMode}
            series={summary?.series || []}
          />

          <div style={{ marginTop: 22 }}>
            <div className="section-header">
              <div>
                <h3>Defasagem Climática (0 a 8 Semanas) — {activeMunObj.nome}</h3>
                <p className="section-desc">
                  Correlação de Pearson (r) entre chuva/temperatura em semanas anteriores (lag 0–8 SE) e casos semanais.
                  O card destacado indica a defasagem de maior magnitude absoluta |r|.
                </p>
              </div>
              {latestClima && (
                <span className="badge">
                  Estação INMET {latestClima.codigo_estacao} ({latestClima.distancia_km ?? "?"} km) • Temp{" "}
                  {latestClima.temp_media_c ?? "—"}°C • Chuva {latestClima.precipitacao_mm ?? "—"} mm
                </span>
              )}
            </div>

            <div className="lag-grid">
              {(summary?.lag_correlations || []).map((item) => {
                const maxMag = Math.max(
                  item.corr_precipitacao !== null ? Math.abs(item.corr_precipitacao) : 0,
                  item.corr_temperatura !== null ? Math.abs(item.corr_temperatura) : 0
                );
                const barPct = Math.min(100, Math.round(maxMag * 100));
                const isPeak = peakLag === item.lag_semanas;

                return (
                  <div
                    key={item.lag_semanas}
                    className={`lag-card ${isPeak || selectedEixo === "clima_lag" ? "peak" : ""}`}
                    title={`Defasagem de ${item.lag_semanas} semana(s) epidemiológica • ${item.n_observacoes} observações pareadas`}
                  >
                    <div className="lag-top">
                      <span className="lag-title">
                        {item.lag_semanas === 0 ? "Mesma SE (0)" : `-${item.lag_semanas} SE`}
                      </span>
                      {isPeak && <span className="lag-peak-pill">Maior |r|</span>}
                    </div>
                    <div className="lag-metric">
                      <span>Chuva (r)</span>
                      <strong>{item.corr_precipitacao ?? "—"}</strong>
                    </div>
                    <div className="lag-metric">
                      <span>Temp (r)</span>
                      <strong>{item.corr_temperatura ?? "—"}</strong>
                    </div>
                    <div className="lag-bar-track">
                      <div className="lag-bar-fill" style={{ width: `${barPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="limitations-box">
            <strong>Limitações metodológicas e governança analítica:</strong>
            <ul>
              {(
                summary?.limitations || [
                  "Ferramenta de apoio à pesquisa e vigilância; não emite alerta oficial de surto nem realiza diagnóstico.",
                  "Proxies de gastroentD-10 A08 e A09) são mantidos separados por especificidade etiológica.",
                  "Registros inferiores a 5 casos são suprimidos (<5) nas exportações para resguardar privacidade.",
                ]
              ).map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div>
          <strong>EPIData Intelligence</strong> • Vigilância Epidemiológica e Análica (Estado do RJ)
        </div>
        <div>© {new Date().getFullYear()} Moacir Fernandes. Todos os direitos reservados.</div>
      </footer>
    </div>
  );
}
