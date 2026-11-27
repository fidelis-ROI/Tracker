import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BOARD_STATUSES, PRIORITIES } from "@/lib/boards";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";

// GET /api/v1/metrics?boardId=&clientId= — medir (contagens de cards)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const { searchParams } = new URL(req.url);
  const boardId = searchParams.get("boardId") || undefined;
  const clientId = searchParams.get("clientId") || undefined;

  const base: Record<string, unknown> = { deletedAt: null };
  if (boardId) base.boardId = boardId;
  if (clientId) base.clientId = clientId;

  const cards = await prisma.boardCard.findMany({
    where: base,
    select: { status: true, priority: true, dueDate: true, assignee: { select: { id: true, name: true } } },
  });

  const now = new Date();
  const byStatus = Object.fromEntries(BOARD_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  const byPriority: Record<string, number> = { baixa: 0, media: 0, alta: 0, sem: 0 };
  const byAssignee: Record<string, { name: string; count: number }> = {};
  let overdue = 0;

  for (const c of cards) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    byPriority[c.priority && PRIORITIES.includes(c.priority as (typeof PRIORITIES)[number]) ? c.priority : "sem"] += 1;
    if (c.dueDate && c.dueDate < now && c.status !== "done") overdue += 1;
    if (c.assignee) {
      byAssignee[c.assignee.id] ??= { name: c.assignee.name, count: 0 };
      byAssignee[c.assignee.id].count += 1;
    }
  }

  const done = byStatus["done"] ?? 0;
  return NextResponse.json({
    total: cards.length,
    open: cards.length - done,
    done,
    overdue,
    byStatus,
    byPriority,
    byAssignee: Object.values(byAssignee).sort((a, b) => b.count - a.count),
  });
}
