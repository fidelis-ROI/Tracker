import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

/**
 * Autenticação da API pública (/api/v1). Token único guardado na variável de
 * ambiente TRACKER_API_TOKEN. Aceita "Authorization: Bearer <token>" ou o
 * header "x-api-key: <token>". Comparação em tempo constante.
 */
export function apiAuthOk(req: NextRequest): boolean {
  const expected = process.env.TRACKER_API_TOKEN;
  if (!expected) return false; // não configurado → nega tudo

  const header = req.headers.get("authorization") || "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const provided = bearer || (req.headers.get("x-api-key") || "").trim();
  if (!provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function apiUnauthorized() {
  return NextResponse.json(
    { error: "unauthorized", message: "Token ausente ou inválido. Envie 'Authorization: Bearer <TRACKER_API_TOKEN>'." },
    { status: 401 },
  );
}
