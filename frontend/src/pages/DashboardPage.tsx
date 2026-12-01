import { useEffect, useMemo, useState } from "react";
import { fetchSummary, getExportUrl, type SummaryResponse } from "../services/api";
import { TopBar } from "../components/TopBar";
import { HeroBanner } from "../components/HeroBanner";
import { HeatmapMatrix } from "../components/HeatmapMatrix";

const EIXOS = [
  { id: "dengue_se", label: "Dengue (SINAN)", tag: "SE" },
  { id: "a08_proxy", label: "Gastroenterite A08", tag: "Proxy" },
  { id: "a09_proxy", label: "Diarreia / GE A09", tag: "Amplo" },
  { id: "clima_lag", label: "Clima Defasado", tag: "0–8 SE" },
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
          <span>Sincronizando dados de {activeMunObj.nome}...</span>
        </div>
      )}

      <main className="grid-main">
        <aside className="panel">
          <h3>Eixos</h3>
          <div style={{ marginTop: 10 }}>
            {EIXOS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`axis-btn ${selectedEixo === item.id ? "active" : ""}`}
                onClick={() => setSelectedEixo(item.id)}
              >
                <span>{item.label}</span>
                <span className="axis-tag">{item.tag}</span>
              </button>
            ))}
          </div>

          <div style={{ marginTop: 18 }}>
            <div className="section-header" style={{ marginBottom: 8 }}>
              <h3>Municípios ({filteredMunicipios.length})</h3>
            </div>
            <div className="mun-scroll">
              {filteredMunicipios.length === 0 ? (
                <div style={{ padding: 14, color: "#94a3b8", textAlign: "center" }}>
                  Nenhum município encontrado.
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

          <div className="export-actions">
            <a
              className="btn-export"
              href={getExportUrl(selectedMunicipio, "csv")}
              target="_blank"
              rel="noreferrer"
            >
              Exportar CSV (&lt;5 oculto)
            </a>
            <a
              className="btn-export"
              href={getExportUrl(selectedMunicipio, "json")}
              target="_blank"
              rel="noreferrer"
            >
              Exportar JSON
            </a>
          </div>
        </aside>

        <section className="panel">
          <div className="kpi-row">
            <div className="kpi-card">
              <div className="kpi-label">Municípios no RJ</div>
              <div className="kpi-value">{summary?.total_municipios ?? 92}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">População ({summary?.periodo_sidra ?? "2026"})</div>
              <div className="kpi-value">
                {(activeMunObj.populacao ?? summary?.populacao_total_sidra ?? 0).toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Ano / Janela</div>
              <div className="kpi-value" style={{ fontSize: "1.12rem" }}>
                {anoFiltro === "all" ? "2023–2026" : anoFiltro} • {janela}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eixo ativo</div>
              <div className="kpi-value" style={{ fontSize: "1.08rem" }}>{activeEixoObj.label}</div>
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
                <h3>Defasagem Climática (0–8 Semanas) — {activeMunObj.nome}</h3>
                <p className="section-desc">
                  Correlação de Pearson (r) entre chuva e temperatura em semanas anteriores e os casos.
                </p>
              </div>
              {latestClima && (
                <span className="badge">
                  Estação {latestClima.codigo_estacao} ({latestClima.distancia_km ?? "?"} km) •{" "}
                  {latestClima.temp_media_c ?? "—"}°C • {latestClima.precipitacao_mm ?? "—"} mm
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
                    title={`Defasagem de ${item.lag_semanas} semana(s) • ${item.n_observacoes} observações`}
                  >
                    <div className="lag-top">
                      <span className="lag-title">
                        {item.lag_semanas === 0 ? "0 SE" : `-${item.lag_semanas} SE`}
                      </span>
                      {isPeak && <span className="lag-peak-pill">Pico</span>}
                    </div>
                    <div className="lag-metric">
                      <span>Chuva</span>
                      <strong>{item.corr_precipitacao ?? "—"}</strong>
                    </div>
                    <div className="lag-submetric">
                      <span>n={item.n_observacoes} • p={item.p_valor_precipitacao ?? "—"}</span>
                    </div>
                    <div className="lag-metric">
                      <span>Temp</span>
                      <strong>{item.corr_temperatura ?? "—"}</strong>
                    </div>
                    <div className="lag-submetric">
                      <span>IC95% {item.ic95_temperatura ? `[${item.ic95_temperatura[0]}, ${item.ic95_temperatura[1]}]` : "—"}</span>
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
            <strong>Limitações metodológicas e governança:</strong>
            <ul>
              {(
                summary?.limitations || [
                  "Ferramenta de apoio à pesquisa e vigilância; não emite alerta oficial de surto.",
                  "Proxies A08 e A09 permanecem separados; contagens < 5 são suprimidas (<5) na exportação.",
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
          <strong>EPIData Intelligence</strong> • Vigilância Epidemiológica e Clima (Estado do RJ)
        </div>
        <div>© {new Date().getFullYear()} Moacir Fernandes. Todos os direitos reservados.</div>
      </footer>
    </div>
  );
}
