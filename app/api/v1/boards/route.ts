import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";

// GET /api/v1/boards — boards + tags (para descobrir os IDs usados ao criar cards)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const boards = await prisma.board.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, name: true, team: true, prefix: true, color: true,
      tags: { select: { id: true, name: true, color: true }, orderBy: { name: "asc" } },
    },
  });

  return NextResponse.json({ count: boards.length, boards });
}
