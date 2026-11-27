import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";

// GET /api/v1/collaborators — operadores (para pegar IDs de responsáveis)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const collaborators = await prisma.collaborator.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, role: true, active: true },
  });

  return NextResponse.json({ count: collaborators.length, collaborators });
}
