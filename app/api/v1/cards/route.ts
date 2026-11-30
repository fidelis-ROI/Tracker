import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity, nextCardCode, BOARD_STATUSES, PRIORITIES } from "@/lib/boards";
import { notify } from "@/lib/notifications";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

const cardSelect = {
  id: true,
  code: true,
  title: true,
  status: true,
  priority: true,
  startDate: true,
  dueDate: true,
  createdAt: true,
  parentId: true,
  board: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
  coAssignee: { select: { id: true, name: true } },
  tag: { select: { id: true, name: true, color: true } },
  client: { select: { id: true, name: true } },
} as const;

// GET /api/v1/cards — lista/filtra cards (acompanhar)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const { searchParams } = new URL(req.url);
  const boardId = searchParams.get("boardId") || undefined;
  const status = searchParams.get("status") || undefined;
  const clientId = searchParams.get("clientId") || undefined;
  const assigneeId = searchParams.get("assigneeId") || undefined;
  const overdue = searchParams.get("overdue") === "true";
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "50", 10) || 50, 1), 200);

  const where: Record<string, unknown> = { deletedAt: null };
  if (boardId) where.boardId = boardId;
  if (status) where.status = status;
  if (clientId) where.clientId = clientId;
  if (assigneeId) where.assigneeId = assigneeId;
  if (overdue) {
    where.dueDate = { lt: new Date() };
    where.status = status ?? { not: "done" };
  }

  const cards = await prisma.boardCard.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  return NextResponse.json({ count: cards.length, cards });
}

// POST /api/v1/cards — cria card (gerar)
const createSchema = z.object({
  boardId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  status: z.enum(BOARD_STATUSES).optional(),
  priority: z.enum(PRIORITIES).nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  tagId: z.string().nullable().optional(),
  clientId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  checklist: z.array(z.object({ text: z.string().min(1), done: z.boolean().optional() })).optional(),
  actorName: z.string().optional(), // quem está criando via API (default "API")
});

export async function POST(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  try {
    const data = createSchema.parse(await req.json());
    const actorName = (data.actorName || "API").trim() || "API";

    const board = await prisma.board.findFirst({ where: { id: data.boardId, deletedAt: null }, select: { id: true } });
    if (!board) return NextResponse.json({ error: "board_not_found" }, { status: 400 });

    const last = await prisma.boardCard.findFirst({
      where: { boardId: data.boardId, status: data.status ?? "backlog", parentId: data.parentId ?? null },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    const code = await nextCardCode(data.boardId);

    const card = await prisma.boardCard.create({
      data: {
        boardId: data.boardId,
        code,
        title: data.title,
        description: data.description ?? null,
        status: data.status ?? "backlog",
        priority: data.priority ?? null,
        order: (last?.order ?? 0) + 1000,
        parentId: data.parentId ?? null,
        assigneeId: data.assigneeId ?? null,
        tagId: data.tagId ?? null,
        clientId: data.clientId ?? null,
        startDate: new Date(),
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        createdByName: actorName,
        createdByEmail: "api",
      },
      select: cardSelect,
    });

    await logActivity(card.id, actorName, "created", data.parentId ? "criou a subtarefa (via API)" : "criou o card (via API)");

    if (data.checklist && data.checklist.length > 0) {
      await prisma.cardChecklistItem.createMany({
        data: data.checklist.map((it, i) => ({ cardId: card.id, text: it.text, done: it.done ?? false, order: (i + 1) * 1000 })),
      });
      await logActivity(card.id, actorName, "checklist", `adicionou ${data.checklist.length} ${data.checklist.length === 1 ? "item" : "itens"} ao checklist (via API)`);
    }

    if (data.assigneeId) {
      await notify({ recipientIds: [data.assigneeId], actorName, type: "assigned", card: { id: card.id, code: card.code, title: card.title, boardId: card.board.id } });
    }

    return NextResponse.json(card, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
