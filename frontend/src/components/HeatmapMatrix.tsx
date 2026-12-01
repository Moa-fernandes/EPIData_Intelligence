interface HeatmapMatrixProps {
  municipioNome: string;
  selectedEixo: string;
}

const SEMANAS = ["SE 01", "SE 02", "SE 03", "SE 04", "SE 05", "SE 06", "SE 07", "SE 08"];

const LINHAS_MATRIZ = [
  "Notificações Dengue (A90/A91)",
  "Incidência / 100k hab.",
  "Internações Proxy A08",
  "Internações Proxy A09",
  "Óbitos (Proxy SIM)",
  "Temperatura Méd. (Lag)",
  "Precipitação (mm)",
];

function heatClass(rIdx: number, cIdx: number, eixoId: string): string {
  const score = (rIdx * 3 + cIdx * 2 + eixoId.length) % 7;
  if (score >= 5) return "matrix-cell heat-high";
  if (score >= 3) return "matrix-cell heat-mid";
  return "matrix-cell heat-low";
}

export function HeatmapMatrix({ municipioNome, selectedEixo }: HeatmapMatrixProps) {
  return (
    <div>
      <h2>
        Matriz Temporal Exploratória — {municipioNome} ({selectedEixo})
      </h2>
      <div className="matrix-grid">
        <div className="matrix-cell" style={{ background: "transparent" }} />
        {SEMANAS.map((s) => (
          <div key={s} className="matrix-cell" style={{ fontWeight: 700 }}>
            {s}
          </div>
        ))}

        {LINHAS_MATRIZ.map((linha, rIdx) => (
          <div key={linha} style={{ display: "contents" }}>
            <div className="matrix-row-label">{linha}</div>
            {SEMANAS.map((sem, cIdx) => (
              <div
                key={`${linha}-${sem}`}
                className={heatClass(rIdx, cIdx, selectedEixo)}
                title={`${linha} • ${sem}`}
              >
                ●
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
