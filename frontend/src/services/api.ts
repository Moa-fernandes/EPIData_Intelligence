export interface MunicipioItem {
  codigo_ibge_7: string;
  codigo_ibge_6: string;
  nome: string;
  populacao?: number;
}

export interface SeriesPoint {
  eixo: string;
  granularidade: string;
  ano: number;
  periodo_num: number;
  casos_brutos: number;
  taxa_100k: number | null;
}

export interface SummaryResponse {
  project: string;
  uf: string;
  total_municipios: number;
  populacao_total_sidra: number;
  periodo_sidra: string;
  selected_municipio?: string;
  municipios: MunicipioItem[];
  series?: SeriesPoint[];
  limitations: string[];
}

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function fetchSummary(municipio = "3304557"): Promise<SummaryResponse> {
  const url = new URL(`${API_BASE}/api/v1/summary`);
  url.searchParams.set("municipio", municipio);
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}
