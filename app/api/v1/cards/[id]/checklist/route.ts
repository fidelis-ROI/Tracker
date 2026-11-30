import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/boards";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

const createSchema = z.object({
  items: z.array(z.object({ text: z.string().min(1), done: z.boolean().optional() })).min(1),
  actorName: z.string().optional(),
});

// POST /api/v1/cards/:id/checklist — adiciona itens ao fim do checklist
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const { id } = await params;
  try {
    const { items, actorName } = createSchema.parse(await req.json());
    const actor = (actorName || "API").trim() || "API";

    const card = await prisma.boardCard.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!card) return NextResponse.json({ error: "card_not_found" }, { status: 404 });

    const last = await prisma.cardChecklistItem.findFirst({
      where: { cardId: id },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    let order = last?.order ?? 0;

    const created = [];
    for (const it of items) {
      order += 1000;
      const item = await prisma.cardChecklistItem.create({
        data: { cardId: id, text: it.text, done: it.done ?? false, order },
        select: { id: true, text: true, done: true, order: true },
      });
      created.push(item);
    }

    const label = items.length === 1 ? "adicionou item ao checklist (via API)" : `adicionou ${items.length} itens ao checklist (via API)`;
    await logActivity(id, actor, "checklist", label);

    return NextResponse.json({ count: created.length, items: created }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
