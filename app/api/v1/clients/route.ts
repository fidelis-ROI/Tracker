import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";

// GET /api/v1/clients — clientes (leitura)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const clients = await prisma.client.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, active: true, brand: true, hasDesigner: true },
  });

  return NextResponse.json({ count: clients.length, clients });
}
