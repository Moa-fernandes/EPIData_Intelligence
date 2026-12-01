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
  periodo_rotulo?: string;
  data_referencia?: string;
  casos_brutos: number;
  taxa_100k: number | null;
}

export interface ClimaSemanaItem {
  codigo_estacao: string;
  distancia_km: number | null;
  ano: number;
  semana_epi: number;
  precipitacao_mm: number | null;
  temp_media_c: number | null;
  umidade_media_pct: number | null;
  dias_validos: number;
}

export interface LagCorrelationItem {
  lag_semanas: number;
  corr_precipitacao: number | null;
  corr_temperatura: number | null;
  n_observacoes: number;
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
  clima_semanal?: ClimaSemanaItem[];
  lag_correlations?: LagCorrelationItem[];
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

export function getExportUrl(municipio: string, fmt: "csv" | "json" = "csv"): string {
  const url = new URL(`${API_BASE}/api/v1/export`);
  url.searchParams.set("municipio", municipio);
  url.searchParams.set("fmt", fmt);
  return url.toString();
}
