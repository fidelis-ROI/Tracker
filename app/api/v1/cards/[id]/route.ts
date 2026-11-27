import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity, STATUS_LABELS, BOARD_STATUSES, PRIORITIES, PRIORITY_LABELS, type BoardStatus, type Priority } from "@/lib/boards";
import { notify } from "@/lib/notifications";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

// GET /api/v1/cards/:id — card completo
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!apiAuthOk(req)) return apiUnauthorized();
  const { id } = await params;

  const card = await prisma.boardCard.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true, boardId: true, code: true, title: true, description: true,
      status: true, priority: true, startDate: true, dueDate: true, createdAt: true, createdByName: true, parentId: true,
      board: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      coAssignee: { select: { id: true, name: true } },
      tag: { select: { id: true, name: true, color: true } },
      client: { select: { id: true, name: true } },
      checklist: { orderBy: { order: "asc" }, select: { id: true, text: true, done: true } },
      comments: { orderBy: { createdAt: "asc" }, select: { id: true, authorName: true, body: true, createdAt: true } },
      subtasks: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, title: true, status: true } },
    },
  });

  if (!card) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(card);
}

// PATCH /api/v1/cards/:id — preencher / mover / atualizar
const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(BOARD_STATUSES).optional(),
  priority: z.enum(PRIORITIES).nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  coAssigneeId: z.string().nullable().optional(),
  tagId: z.string().nullable().optional(),
  clientId: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  actorName: z.string().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!apiAuthOk(req)) return apiUnauthorized();
  const { id } = await params;

  try {
    const data = updateSchema.parse(await req.json());
    const actorName = (data.actorName || "API").trim() || "API";

    const before = await prisma.boardCard.findFirst({
      where: { id, deletedAt: null },
      select: { status: true, priority: true, assigneeId: true, dueDate: true, title: true },
    });
    if (!before) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const card = await prisma.boardCard.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        assigneeId: data.assigneeId,
        coAssigneeId: data.coAssigneeId,
        tagId: data.tagId,
        clientId: data.clientId,
        startDate: data.startDate !== undefined ? (data.startDate ? new Date(data.startDate) : null) : undefined,
        dueDate: data.dueDate !== undefined ? (data.dueDate ? new Date(data.dueDate) : null) : undefined,
      },
      select: {
        id: true, boardId: true, code: true, title: true, status: true, priority: true, dueDate: true,
        assignee: { select: { id: true, name: true } }, tag: { select: { id: true, name: true } }, client: { select: { id: true, name: true } },
      },
    });

    // Timeline das mudanças relevantes.
    if (data.status && data.status !== before.status) await logActivity(id, actorName, "status", `moveu para "${STATUS_LABELS[data.status as BoardStatus]}" (via API)`);
    if (data.priority !== undefined && data.priority !== before.priority) await logActivity(id, actorName, "priority", data.priority ? `prioridade ${PRIORITY_LABELS[data.priority as Priority]} (via API)` : "removeu a prioridade (via API)");
    if (data.title && data.title !== before.title) await logActivity(id, actorName, "title", "renomeou o card (via API)");

    // Notifica novo responsável.
    if (data.assigneeId !== undefined && data.assigneeId !== before.assigneeId && data.assigneeId) {
      await logActivity(id, actorName, "assignee", "atribuiu o card (via API)");
      await notify({ recipientIds: [data.assigneeId], actorName, type: "assigned", card: { id: card.id, code: card.code, title: card.title, boardId: card.boardId } });
    }

    return NextResponse.json(card);
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
