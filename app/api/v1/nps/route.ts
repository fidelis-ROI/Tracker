import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";

// GET /api/v1/nps?clientId=&month=&limit= — respostas de NPS (leitura)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId") || undefined;
  const month = searchParams.get("month") || undefined;
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "100", 10) || 100, 1), 500);

  const where: Record<string, unknown> = {};
  if (clientId) where.clientId = clientId;
  if (month) where.month = month;

  const responses = await prisma.npsResponse.findMany({
    where,
    orderBy: { submittedAt: "desc" },
    take: limit,
    select: {
      id: true, month: true, trafegoScore: true, designerScore: true, feedback: true, submittedAt: true,
      client: { select: { id: true, name: true } },
      trafego: { select: { id: true, name: true } },
      designer: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ count: responses.length, responses });
}
