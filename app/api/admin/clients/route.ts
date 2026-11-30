import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/),
  hasDesigner: z.boolean().default(true),
  active: z.boolean().default(true),
  brand: z.enum(["roi", "nitroads"]).default("roi"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  ticket: z.number().nullable().optional(),
  contractDate: z.string().nullable().optional(),
  services: z.array(z.string()).nullable().optional(),
  setupFee: z.number().nullable().optional(),
  setupInstallments: z.number().int().min(1).nullable().optional(),
  operatorIds: z.array(z.string()).optional(),
  links: z.array(z.object({ label: z.string().min(1), url: z.string().min(1) })).optional(),
  driveUrl: z.string().nullable().optional(),
  usefulInfo: z.string().nullable().optional(),
  logoUrl1: z.string().nullable().optional(),
  logoUrl2: z.string().nullable().optional(),
  logoUrl3: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const isAdmin = session.user.role === "admin";

  const clients = await prisma.client.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      active: true,
      hasDesigner: true,
      brand: true,
      color: true,
      createdAt: true,
      driveUrl: true,
      usefulInfo: true,
      logoUrl1: true,
      logoUrl2: true,
      logoUrl3: true,
      notes: true,
      ...(isAdmin ? { ticket: true, contractDate: true, services: true, setupFee: true, setupInstallments: true } : {}),
      operators: {
        select: {
          collaborator: { select: { id: true, name: true } },
        },
      },
      links: { select: { id: true, label: true, url: true }, orderBy: { order: "asc" } },
    },
  });

  const result = clients.map(c => ({
    ...c,
    operators: c.operators.map(o => o.collaborator),
  }));

  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { operatorIds, links, ...rest } = createSchema.parse(body);

    const existing = await prisma.client.findUnique({ where: { slug: rest.slug } });
    if (existing) return NextResponse.json({ error: "slug_taken" }, { status: 409 });

    const client = await prisma.client.create({
      data: {
        name: rest.name,
        slug: rest.slug,
        hasDesigner: rest.hasDesigner,
        active: rest.active,
        brand: rest.brand,
        color: rest.color ?? undefined,
        ticket: rest.ticket,
        contractDate: rest.contractDate ? new Date(rest.contractDate) : undefined,
        services: rest.services ? JSON.stringify(rest.services) : undefined,
        setupFee: rest.setupFee ?? undefined,
        setupInstallments: rest.setupInstallments ?? undefined,
        driveUrl: rest.driveUrl ?? undefined,
        usefulInfo: rest.usefulInfo ?? undefined,
        logoUrl1: rest.logoUrl1 ?? undefined,
        logoUrl2: rest.logoUrl2 ?? undefined,
        logoUrl3: rest.logoUrl3 ?? undefined,
        notes: rest.notes ?? undefined,
      },
    });

    if (operatorIds && operatorIds.length > 0) {
      await prisma.clientOperator.createMany({
        data: operatorIds.map(collaboratorId => ({ clientId: client.id, collaboratorId })),
      });
    }

    if (links && links.length > 0) {
      await prisma.clientLink.createMany({
        data: links.map((l, i) => ({ clientId: client.id, label: l.label, url: l.url, order: i })),
      });
    }

    return NextResponse.json(client, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
