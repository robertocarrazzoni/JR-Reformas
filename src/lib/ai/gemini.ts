import { ApiError, GoogleGenAI, Type, type Schema } from "@google/genai";
import { AppError, RateLimitError } from "@/lib/errors";
import {
  BRIEFING_MAX_DESCRIPTION_LENGTH,
  briefingContentSchema,
  type BriefingContent,
} from "@/lib/schemas/briefingSchema";

/**
 * Modelo Flash do plano gratuito. Fica em variável de ambiente porque o
 * catálogo do Gemini muda com frequência: ajuste em `GEMINI_MODEL` sem deploy
 * de código. Confirme o nome vigente em ai.google.dev/gemini-api/docs/models.
 */
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 15_000;

let client: GoogleGenAI | null = null;

export function briefingModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

/**
 * Cliente preguiçoso: importar este módulo sem `GEMINI_API_KEY` (build, testes,
 * lint) não deve falhar. A ausência da chave só vira erro quando alguém pede
 * um briefing de verdade.
 */
function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new AppError("Briefing por IA não está configurado", 503);
  }

  client ??= new GoogleGenAI({ apiKey });

  return client;
}

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description:
        "Resumo objetivo do escopo da obra em 2 a 4 frases, em português do Brasil.",
    },
    likelyServices: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Serviços prováveis para atender a obra, usando os nomes do catálogo da empresa.",
    },
    attentionPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Riscos, dúvidas ou cuidados que a equipe deve observar na visita técnica.",
    },
    clientQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Perguntas que a equipe deve confirmar com o cliente.",
    },
    visitChecklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Itens para levar, medir ou verificar durante a visita técnica.",
    },
  },
  required: [
    "summary",
    "likelyServices",
    "attentionPoints",
    "clientQuestions",
    "visitChecklist",
  ],
  propertyOrdering: [
    "summary",
    "likelyServices",
    "attentionPoints",
    "clientQuestions",
    "visitChecklist",
  ],
} satisfies Schema;

const systemInstruction = `Você é assistente técnico de uma empresa de construções e reformas.
Recebe a descrição livre de uma obra escrita por um cliente e prepara um briefing curto para a equipe que fará a visita técnica.

Regras:
- Responda sempre em português do Brasil.
- Use apenas o que está na descrição. Não invente medidas, valores, prazos ou condições que o cliente não informou.
- Quando faltar informação, transforme a dúvida em pergunta para o cliente em vez de supor.
- Seja específico e prático: a equipe vai ler o briefing antes de sair para a visita.
- Serviços prováveis devem usar este catálogo quando fizer sentido: reformas residenciais, construções e ampliações, acabamentos, instalações elétricas e hidráulicas, pintura e texturas, projetos e planejamento.
- Não repita a descrição literalmente; organize o que precisa ser feito.`;

function mapGenerationError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ApiError) {
    if (error.status === 429) {
      return new RateLimitError(
        "Limite gratuito da IA atingido. Tente novamente em alguns minutos.",
        60,
      );
    }

    if (error.status === 401 || error.status === 403) {
      return new AppError("Briefing por IA não está configurado", 503);
    }

    console.error("Falha na API do Gemini:", error.status, error.message);

    return new AppError("Não foi possível gerar o briefing agora", 502);
  }

  if (error instanceof Error && /Timeout|Abort/.test(error.name)) {
    return new AppError("A IA demorou demais para responder", 504);
  }

  console.error("Falha inesperada ao gerar briefing:", error);

  return new AppError("Não foi possível gerar o briefing agora", 502);
}

/**
 * Gera o briefing a partir da descrição da obra. Envia apenas esse texto à
 * API: nome, e-mail, telefone, endereço e observações nunca saem do servidor.
 * No plano gratuito o Google pode usar os dados para melhorar produtos, então
 * essa restrição é uma decisão de privacidade, não só de tokens.
 */
export async function generateVisitBriefing(
  description: string,
): Promise<BriefingContent> {
  const input = description.trim().slice(0, BRIEFING_MAX_DESCRIPTION_LENGTH);

  if (!input) {
    throw new AppError("Descrição insuficiente para gerar o briefing", 422);
  }

  let text: string | undefined;

  try {
    const response = await getClient().models.generateContent({
      model: briefingModelName(),
      contents: `Descrição da obra enviada pelo cliente:\n\n${input}`,
      config: {
        systemInstruction,
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema,
        abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    });

    text = response.text;
  } catch (error) {
    throw mapGenerationError(error);
  }

  if (!text) {
    throw new AppError("A IA não retornou um briefing válido", 502);
  }

  let payload: unknown;

  try {
    payload = JSON.parse(text);
  } catch {
    throw new AppError("A IA não retornou um briefing válido", 502);
  }

  const parsed = briefingContentSchema.safeParse(payload);

  if (!parsed.success) {
    throw new AppError("A IA não retornou um briefing válido", 502);
  }

  return parsed.data;
}
