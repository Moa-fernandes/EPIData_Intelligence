import type { MunicipioItem } from "../services/api";

interface TopBarProps {
  municipios: MunicipioItem[];
  selectedMunicipio: string;
  onSelectMunicipio: (code: string) => void;
  janela: string;
  onSelectJanela: (val: string) => void;
  search: string;
  onSearchChange: (val: string) => void;
}

export function TopBar({
  municipios,
  selectedMunicipio,
  onSelectMunicipio,
  janela,
  onSelectJanela,
  search,
  onSearchChange,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand-pill">
        <span>EPIData Intelligence</span>
        <span className="badge">MVP • RJ</span>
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
          aria-label="Janela temporal"
          value={janela}
          onChange={(e) => onSelectJanela(e.target.value)}
        >
          <option value="14d">Últimas 2 SE</option>
          <option value="28d">Últimas 4 SE</option>
          <option value="52w">52 Semanas (Teste)</option>
        </select>

        <input
          type="text"
          placeholder="Filtrar município..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </header>
  );
}
