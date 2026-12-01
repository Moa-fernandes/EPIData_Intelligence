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
    const targetFile = path.join(dataDir, "by_municipio", `${rawCode}.json`);
    const fallbackFile = path.join(dataDir, "by_municipio", "3304557.json");

    const chosen = fs.existsSync(targetFile) ? targetFile : fallbackFile;
    if (!fs.existsSync(chosen)) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ error: "Arquivo do município não encontrado." }),
      };
    }

    const content = fs.readFileSync(chosen, "utf-8");
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=300",
      },
      body: content,
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: String(err) }),
    };
  }
};
