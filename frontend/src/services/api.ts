export interface MunicipioItem {
  codigo_ibge_7: string;
  codigo_ibge_6: string;
  nome: string;
}

export interface SummaryResponse {
  project: string;
  uf: string;
  total_municipios: number;
  populacao_total_sidra: number;
  periodo_sidra: string;
  municipios: MunicipioItem[];
  limitations: string[];
}

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function fetchSummary(): Promise<SummaryResponse> {
  const res = await fetch(`${API_BASE}/api/v1/summary`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}
