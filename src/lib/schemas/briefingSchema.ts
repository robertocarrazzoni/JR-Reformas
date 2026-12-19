import { z } from "zod";

/** Versão do prompt gravada junto do briefing (permite saber o que gerou cada registro). */
export const BRIEFING_PROMPT_VERSION = "v1";

/**
 * A descrição é enviada à API do Gemini, então limitamos o tamanho: além de
 * economizar tokens, evita que o campo livre vire um vetor de custo/quota.
 */
export const BRIEFING_MAX_DESCRIPTION_LENGTH = 2000;

const list = (max: number) =>
  z.array(z.string().trim().min(1).max(200)).max(max);

/**
 * Formato de saída da IA. As listas aceitam zero itens de propósito: o modelo
 * pode não ter informação suficiente e é melhor exibir menos do que falhar.
 */
export const briefingContentSchema = z.object({
  summary: z.string().trim().min(1).max(1200),
  likelyServices: list(6),
  attentionPoints: list(8),
  clientQuestions: list(8),
  visitChecklist: list(10),
});

export type BriefingContent = z.infer<typeof briefingContentSchema>;

/** Corpo opcional do POST: `force` regenera mesmo se já existir briefing. */
export const generateBriefingSchema = z.object({
  force: z.boolean().optional(),
});

export type GenerateBriefingInput = z.infer<typeof generateBriefingSchema>;
