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
  taxa_bayesiana_100k?: number | null;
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
  p_valor_precipitacao?: number | null;
  ic95_precipitacao?: [number, number] | null;
  corr_temperatura: number | null;
  p_valor_temperatura?: number | null;
  ic95_temperatura?: [number, number] | null;
  n_observacoes: number;
  amostra_reduzida?: boolean;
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

const API_BASE = import.meta.env.VITE_API_URL || "";

export async function fetchSummary(municipio = "3304557"): Promise<SummaryResponse> {
  const base = API_BASE || window.location.origin;
  const url = new URL(`${base}/api/v1/summary`);
  url.searchParams.set("municipio", municipio);
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export function getExportUrl(municipio: string, fmt: "csv" | "json" = "csv"): string {
  const base = API_BASE || window.location.origin;
  const url = new URL(`${base}/api/v1/export`);
  url.searchParams.set("municipio", municipio);
  url.searchParams.set("fmt", fmt);
  return url.toString();
}
