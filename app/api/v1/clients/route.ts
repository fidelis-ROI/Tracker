import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAuthOk, apiUnauthorized } from "@/lib/apiAuth";
import { z } from "zod";

// GET /api/v1/clients — clientes (leitura)
export async function GET(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  const clients = await prisma.client.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, active: true, brand: true, hasDesigner: true, color: true },
  });

  return NextResponse.json({ count: clients.length, clients });
}

// gera um slug a partir do nome (minúsculas, sem acento, só a-z 0-9 e -)
function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const createSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/).optional(),
  hasDesigner: z.boolean().optional(),
  active: z.boolean().optional(),
  brand: z.enum(["roi", "nitroads"]).optional(),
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

// POST /api/v1/clients — cria cliente
export async function POST(req: NextRequest) {
  if (!apiAuthOk(req)) return apiUnauthorized();

  try {
    const body = await req.json();
    const { operatorIds, links, ...rest } = createSchema.parse(body);

    // slug: usa o enviado ou deriva do nome; garante unicidade com sufixo numérico
    const base = rest.slug || slugify(rest.name);
    if (!base) return NextResponse.json({ error: "invalid_slug", message: "Não foi possível gerar um slug a partir do nome; envie 'slug' manualmente." }, { status: 400 });

    let slug = base;
    for (let i = 2; ; i++) {
      const existing = await prisma.client.findUnique({ where: { slug } });
      if (!existing) break;
      // se o slug veio explícito no body, não inventa variação — devolve conflito
      if (rest.slug) return NextResponse.json({ error: "slug_taken", message: `O slug '${rest.slug}' já está em uso.` }, { status: 409 });
      slug = `${base}-${i}`;
    }

    const client = await prisma.client.create({
      data: {
        name: rest.name,
        slug,
        hasDesigner: rest.hasDesigner ?? true,
        active: rest.active ?? true,
        brand: rest.brand ?? "roi",
        color: rest.color ?? undefined,
        ticket: rest.ticket ?? undefined,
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

    return NextResponse.json(
      { id: client.id, name: client.name, slug: client.slug, active: client.active, brand: client.brand, hasDesigner: client.hasDesigner, color: client.color },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "validation", issues: err.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
