import { useEffect, useMemo, useState } from "react";
import { fetchSummary, getExportUrl, type SummaryResponse } from "../services/api";
import { TopBar } from "../components/TopBar";
import { HeroBanner } from "../components/HeroBanner";
import { HeatmapMatrix } from "../components/HeatmapMatrix";

const EIXOS = [
  { id: "dengue_se", label: "Dengue (SE)", count: "CID A90/A91" },
  { id: "a08_proxy", label: "Gastroenterite A08", count: "Proxy Viral" },
  { id: "a09_proxy", label: "Diarreia/GE A09", count: "Proxy Amplo" },
  { id: "clima_lag", label: "Clima Defasado", count: "0–8 Semanas" },
];

export function DashboardPage() {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [selectedMunicipio, setSelectedMunicipio] = useState<string>("3304557");
  const [selectedEixo, setSelectedEixo] = useState<string>("dengue_se");
  const [janela, setJanela] = useState<string>("28d");
  const [search, setSearch] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [showRefModal, setShowRefModal] = useState<boolean>(false);

  useEffect(() => {
    fetchSummary(selectedMunicipio)
      .then((data) => {
        setSummary(data);
        setError(null);
      })
      .catch((err: Error) => {
        setError(`API offline ou inacessível (${err.message})`);
      });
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

  return (
    <div>
      <TopBar
        municipios={filteredMunicipios.length > 0 ? filteredMunicipios : summary?.municipios || []}
        selectedMunicipio={selectedMunicipio}
        onSelectMunicipio={setSelectedMunicipio}
        janela={janela}
        onSelectJanela={setJanela}
        search={search}
        onSearchChange={setSearch}
      />

      <HeroBanner municipio={activeMunObj} />

      {error && (
        <div style={{ margin: "0 20px 14px", color: "#fbbf24", fontSize: "0.9rem" }}>
          {error} — Verifique se o FastAPI está rodando na porta 8000.
        </div>
      )}

      <main className="grid-main">
        <aside className="panel">
          <h3>Eixos & Indicadores</h3>
          {EIXOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`axis-btn ${selectedEixo === item.id ? "active" : ""}`}
              onClick={() => setSelectedEixo(item.id)}
            >
              <span>{item.label}</span>
              <span style={{ opacity: 0.75, fontSize: "0.78rem" }}>{item.count}</span>
            </button>
          ))}

          <div style={{ marginTop: 14 }}>
            <h3>Municípios ({filteredMunicipios.length})</h3>
            <div className="mun-scroll">
              {filteredMunicipios.slice(0, 30).map((m) => (
                <div
                  key={m.codigo_ibge_7}
                  onClick={() => setSelectedMunicipio(m.codigo_ibge_7)}
                  className={`mun-row ${m.codigo_ibge_7 === selectedMunicipio ? "selected" : ""}`}
                >
                  <span>{m.nome}</span>
                  <span style={{ color: "#64748b", fontSize: "0.75rem" }}>{m.codigo_ibge_7}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="export-actions">
            <a
              className="btn-export"
              href={getExportUrl(selectedMunicipio, "csv")}
              target="_blank"
              rel="noreferrer"
            >
              Exportar CSV (&lt;5 suprimido)
            </a>
            <a
              className="btn-export"
              href={getExportUrl(selectedMunicipio, "json")}
              target="_blank"
              rel="noreferrer"
            >
              JSON
            </a>
          </div>

          <button
            type="button"
            className="axis-btn"
            style={{ marginTop: 12, justifyContent: "center", borderColor: "rgba(34, 211, 238, 0.35)" }}
            onClick={() => setShowRefModal((v) => !v)}
          >
            {showRefModal ? "Ocultar Referência UX" : "Ver Referência Visual (Detecta)"}
          </button>
        </aside>

        <section className="panel">
          <div className="kpi-row">
            <div className="kpi-card">
              <div className="kpi-label">Municípios monitorados (RJ)</div>
              <div className="kpi-value">{summary?.total_municipios ?? 92}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">População SIDRA ({summary?.periodo_sidra ?? "2026"})</div>
              <div className="kpi-value">
                {(activeMunObj.populacao ?? summary?.populacao_total_sidra ?? 0).toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Janela selecionada</div>
              <div className="kpi-value">{janela}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eixo ativo</div>
              <div className="kpi-value" style={{ fontSize: "1.05rem" }}>{activeEixoObj.label}</div>
            </div>
          </div>

          <HeatmapMatrix
            municipioNome={activeMunObj.nome}
            selectedEixo={selectedEixo}
            janela={janela}
            series={summary?.series || []}
          />

          <div style={{ marginTop: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>
                Defasagem Climática (0–8 Semanas) — {activeMunObj.nome}
              </h3>
              {latestClima && (
                <span className="badge">
                  Estação {latestClima.codigo_estacao} ({latestClima.distancia_km ?? "?"} km) • Temp {latestClima.temp_media_c ?? "—"}°C • Chuva {latestClima.precipitacao_mm ?? "—"} mm
                </span>
              )}
            </div>

            <div className="lag-grid">
              {(summary?.lag_correlations || []).map((item) => (
                <div
                  key={item.lag_semanas}
                  className="lag-card"
                  style={{
                    borderColor: selectedEixo === "clima_lag" ? "rgba(34, 211, 238, 0.45)" : undefined,
                  }}
                >
                  <div style={{ fontWeight: 700, color: "#e0f2fe" }}>Lag {item.lag_semanas} SE</div>
                  <div style={{ color: "#94a3b8", marginTop: 2 }}>
                    Chuva r: <strong style={{ color: "#f1f5f9" }}>{item.corr_precipitacao ?? "—"}</strong>
                  </div>
                  <div style={{ color: "#94a3b8" }}>
                    Temp r: <strong style={{ color: "#f1f5f9" }}>{item.corr_temperatura ?? "—"}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {showRefModal && (
            <div style={{ marginTop: 16 }}>
              <h3>Referência de Layout Analítico (`docs/layoutPhoto.jpg`)</h3>
              <img
                src="/layoutPhoto.jpg"
                alt="Referência visual de painel epidemiológico"
                style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(56, 189, 248, 0.2)" }}
              />
            </div>
          )}

          <div className="limitations-box">
            <strong>Limitações e governança (MVP):</strong>
            <ul>
              {(
                summary?.limitations || [
                  "Apoio à pesquisa e vigilância; não realiza diagnóstico nem emite alerta oficial.",
                  "Proxies A08 e A09 analisados separadamente; A08+A09 apenas indicador amplo.",
                ]
              ).map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
