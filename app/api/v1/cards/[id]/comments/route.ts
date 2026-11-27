import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/boards";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

const schema = z.object({ body: z.string().min(1), actorName: z.string().optional() });

// POST /api/v1/cards/:id/comments — adiciona comentário
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!apiAuthOk(req)) return apiUnauthorized();
  const { id } = await params;

  try {
    const { body, actorName } = schema.parse(await req.json());
    const author = (actorName || "API").trim() || "API";

    const card = await prisma.boardCard.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!card) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const comment = await prisma.cardComment.create({
      data: { cardId: id, authorName: author, authorEmail: "api", body },
      select: { id: true, authorName: true, body: true, createdAt: true },
    });
    await logActivity(id, author, "comment", "comentou (via API)");

    return NextResponse.json(comment, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
