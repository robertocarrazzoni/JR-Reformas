import { briefingModelName, generateVisitBriefing } from "@/lib/ai/gemini";
import type { AuthenticatedUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  BRIEFING_PROMPT_VERSION,
  type GenerateBriefingInput,
} from "@/lib/schemas/briefingSchema";
import { consumeRateLimitService } from "@/services/rateLimitService";

/** Protege a cota gratuita do Gemini de cliques repetidos no painel. */
export const BRIEFING_RATE_LIMIT = 10;
export const BRIEFING_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Gera (ou devolve) o briefing de um agendamento. Sem `force`, um briefing já
 * existente é retornado sem chamar a IA — a geração é cara e limitada, então o
 * caminho padrão é idempotente.
 */
export async function generateBriefingService(
  appointmentId: string,
  actor: AuthenticatedUser,
  options: GenerateBriefingInput = {},
) {
  if (actor.role !== "ADMIN") {
    throw new AppError("Acesso proibido", 403);
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, description: true, briefing: true },
  });

  if (!appointment) {
    throw new AppError("Agendamento não encontrado", 404);
  }

  if (appointment.briefing && !options.force) {
    return appointment.briefing;
  }

  await consumeRateLimitService(
    `briefing:user:${actor.userId}`,
    BRIEFING_RATE_LIMIT,
    BRIEFING_RATE_LIMIT_WINDOW_MS,
  );

  const content = await generateVisitBriefing(appointment.description);
  const metadata = {
    model: briefingModelName(),
    promptVersion: BRIEFING_PROMPT_VERSION,
  };

  return prisma.appointmentBriefing.upsert({
    where: { appointmentId },
    create: { appointmentId, ...content, ...metadata },
    update: { ...content, ...metadata },
  });
}
