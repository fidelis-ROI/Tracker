import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/boards";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

const patchSchema = z
  .object({
    done: z.boolean().optional(),
    text: z.string().min(1).optional(),
    actorName: z.string().optional(),
  })
  .refine(d => d.done !== undefined || d.text !== undefined, { message: "envie 'done' e/ou 'text'" });

// PATCH /api/v1/cards/:id/checklist/:itemId — marca feito/reabre ou edita o texto
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const { id, itemId } = await params;
  try {
    const { done, text, actorName } = patchSchema.parse(await req.json());
    const actor = (actorName || "API").trim() || "API";

    // garante que o item pertence ao card informado na URL
    const existing = await prisma.cardChecklistItem.findFirst({ where: { id: itemId, cardId: id }, select: { id: true, done: true } });
    if (!existing) return NextResponse.json({ error: "item_not_found" }, { status: 404 });

    const item = await prisma.cardChecklistItem.update({
      where: { id: itemId },
      data: { ...(done !== undefined ? { done } : {}), ...(text !== undefined ? { text } : {}) },
      select: { id: true, text: true, done: true, order: true },
    });

    // só registra na timeline quando o estado de conclusão muda
    if (done !== undefined && done !== existing.done) {
      await logActivity(id, actor, "checklist", done ? "marcou item do checklist como feito (via API)" : "reabriu item do checklist (via API)");
    }

    return NextResponse.json(item);
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
