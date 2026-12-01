import type { MunicipioItem } from "../services/api";

interface TopBarProps {
  municipios: MunicipioItem[];
  selectedMunicipio: string;
  onSelectMunicipio: (code: string) => void;
  janela: string;
  onSelectJanela: (val: string) => void;
  anoFiltro: string;
  onSelectAno: (val: string) => void;
  metricMode: "casos" | "taxa";
  onSelectMetricMode: (mode: "casos" | "taxa") => void;
  search: string;
  onSearchChange: (val: string) => void;
}

export function TopBar({
  municipios,
  selectedMunicipio,
  onSelectMunicipio,
  janela,
  onSelectJanela,
  anoFiltro,
  onSelectAno,
  metricMode,
  onSelectMetricMode,
  search,
  onSearchChange,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand-pill">
        <span className="brand-dot" aria-hidden="true" />
        <span>EPIData Intelligence</span>
        <span className="badge">Vigilância RJ • 92 Municípios</span>
      </div>

      <div className="filters-bar">
        <select
          aria-label="Selecionar município"
          value={selectedMunicipio}
          onChange={(e) => onSelectMunicipio(e.target.value)}
        >
          {municipios.map((m) => (
            <option key={m.codigo_ibge_7} value={m.codigo_ibge_7}>
              {m.nome} — RJ ({m.codigo_ibge_7})
            </option>
          ))}
        </select>

        <select
          aria-label="Selecionar ano de referência"
          value={anoFiltro}
          onChange={(e) => onSelectAno(e.target.value)}
        >
          <option value="all">Todos os anos (2023–2026)</option>
          <option value="2026">Ano 2026 (Vigente)</option>
          <option value="2025">Ano 2025</option>
          <option value="2024">Ano 2024</option>
          <option value="2023">Ano 2023</option>
        </select>

        <select
          aria-label="Janela de períodos"
          value={janela}
          onChange={(e) => onSelectJanela(e.target.value)}
        >
          <option value="14d">4 Períodos (Curto)</option>
          <option value="28d">8 Períodos (Médio)</option>
          <option value="52w">12 Períodos (Ampliado)</option>
        </select>

        <div className="segmented-control" role="group" aria-label="Unidade de visualização">
          <button
            type="button"
            className={`seg-btn ${metricMode === "casos" ? "active" : ""}`}
            onClick={() => onSelectMetricMode("casos")}
          >
            Casos
          </button>
          <button
            type="button"
            className={`seg-btn ${metricMode === "taxa" ? "active" : ""}`}
            onClick={() => onSelectMetricMode("taxa")}
          >
            Taxa /100k
          </button>
        </div>

        <input
          type="search"
          aria-label="Buscar município por nome ou código IBGE"
          placeholder="Buscar município ou IBGE..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </header>
  );
}
