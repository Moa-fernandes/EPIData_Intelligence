import type { Handler } from "@netlify/functions";
import fs from "node:fs";
import path from "node:path";

export const handler: Handler = async (event) => {
  try {
    const candidatePaths = [
      path.resolve(__dirname, "../../public/summary-default.json"),
      path.resolve(process.cwd(), "public/summary-default.json"),
      path.resolve(process.cwd(), "frontend/public/summary-default.json"),
    ];

    const jsonPath = candidatePaths.find((p) => fs.existsSync(p));
    if (!jsonPath) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Snapshot de dados não encontrado no build." }),
      };
    }

    const raw = fs.readFileSync(jsonPath, "utf-8");
    const data = JSON.parse(raw);
    const municipio = event.queryStringParameters?.municipio;
    if (municipio) {
      data.selected_municipio = municipio;
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: String(err) }),
    };
  }
};
