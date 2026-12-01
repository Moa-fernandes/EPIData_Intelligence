import type { Handler } from "@netlify/functions";
import fs from "node:fs";
import path from "node:path";

function resolveDataDir(): string {
  const candidates = [
    path.resolve(__dirname, "../../public/data"),
    path.resolve(process.cwd(), "public/data"),
    path.resolve(process.cwd(), "frontend/public/data"),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error("Diretório public/data não encontrado no bundle.");
  }
  return found;
}

export const handler: Handler = async (event) => {
  try {
    const dataDir = resolveDataDir();
    const rawCode = (event.queryStringParameters?.municipio || "3304557").replace(/\D/g, "");
    const fmt = (event.queryStringParameters?.fmt || "csv").toLowerCase();
    const eixoFilter = event.queryStringParameters?.eixo || null;

    const chosen = path.join(dataDir, "by_municipio", `${rawCode}.json`);
    if (!fs.existsSync(chosen)) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ error: "Município não encontrado para exportação." }),
      };
    }

    const data = JSON.parse(fs.readFileSync(chosen, "utf-8"));
    let rows: Array<Record<string, unknown>> = Array.isArray(data.series) ? data.series : [];
    if (eixoFilter) {
      rows = rows.filter((r) => r.eixo === eixoFilter);
    }

    const sanitizedRows = rows.map((r) => {
      const casosNum = Number(r.casos_brutos ?? 0);
      const suppressed = casosNum > 0 && casosNum < 5;
      return {
        ...r,
        casos_exportacao: suppressed ? "<5" : casosNum,
        taxa_100k_exportacao: suppressed ? null : r.taxa_100k,
        taxa_bayesiana_100k_exportacao: suppressed ? null : r.taxa_bayesiana_100k,
      };
    });

    if (fmt === "json") {
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="epidata_${rawCode}.json"`,
        },
        body: JSON.stringify(
          {
            municipio: rawCode,
            supressao_pequenas_celulas: "<5",
            registros: sanitizedRows,
          },
          null,
          2
        ),
      };
    }

    const headers = [
      "eixo",
      "granularidade",
      "ano",
      "periodo_num",
      "casos_exportacao",
      "taxa_100k_exportacao",
      "taxa_bayesiana_100k_exportacao",
    ];
    const csvLines = [
      headers.join(","),
      ...sanitizedRows.map((r) =>
        headers
          .map((h) => {
            const val = r[h];
            return val === null || val === undefined ? "" : String(val);
          })
          .join(",")
      ),
    ];

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="epidata_${rawCode}.csv"`,
      },
      body: csvLines.join("\n"),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: String(err) }),
    };
  }
};
