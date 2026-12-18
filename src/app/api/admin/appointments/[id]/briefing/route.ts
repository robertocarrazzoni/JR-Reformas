import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { AUTH_COOKIE } from "@/lib/authCookie";
import { handleRouteError } from "@/lib/http";
import { generateBriefingSchema } from "@/lib/schemas/briefingSchema";
import { serializeAppointmentBriefing } from "@/lib/serializers";
import { generateBriefingService } from "@/services/briefingService";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * O corpo é opcional (`{ "force": true }` para regenerar). Ler como texto
 * evita que um POST sem corpo vire erro de JSON no `request.json()`.
 */
async function readOptionalBody(request: Request): Promise<unknown> {
  const raw = await request.text();

  if (!raw.trim()) {
    return {};
  }

  return JSON.parse(raw);
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const token = (await cookies()).get(AUTH_COOKIE)?.value;
    const actor = await getAuthenticatedAdmin(token);
    const { id } = await params;

    let body: unknown;

    try {
      body = await readOptionalBody(request);
    } catch {
      return NextResponse.json({ message: "Dados inválidos" }, { status: 400 });
    }

    const input = generateBriefingSchema.parse(body);
    const briefing = await generateBriefingService(id, actor, input);

    return NextResponse.json(serializeAppointmentBriefing(briefing), {
      status: 200,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
