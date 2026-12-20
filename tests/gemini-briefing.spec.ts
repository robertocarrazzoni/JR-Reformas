import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

const mockGenerateContent = jest.fn<(...args: unknown[]) => Promise<unknown>>();

class FakeApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type GeminiModule = typeof import("@/lib/ai/gemini");
type ErrorsModule = typeof import("@/lib/errors");

let gemini: GeminiModule;
let errors: ErrorsModule;

function loadModules() {
  jest.resetModules();
  jest.doMock("@google/genai", () => ({
    ApiError: FakeApiError,
    GoogleGenAI: class {
      models = { generateContent: mockGenerateContent };
    },
    Type: { STRING: "STRING", ARRAY: "ARRAY", OBJECT: "OBJECT" },
  }));

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  gemini = require("@/lib/ai/gemini") as GeminiModule;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  errors = require("@/lib/errors") as ErrorsModule;
}

const briefingContent = {
  summary: "Reforma de cozinha com troca de bancada.",
  likelyServices: ["Reformas residenciais"],
  attentionPoints: ["Verificar ponto de água"],
  clientQuestions: ["Qual a metragem?"],
  visitChecklist: ["Trena"],
};

interface GenerateConfig {
  systemInstruction?: string;
  responseMimeType?: string;
  responseSchema?: { required?: string[] };
  abortSignal?: unknown;
}

function lastCall() {
  return mockGenerateContent.mock.calls.at(-1)?.[0] as {
    model: string;
    contents: string;
    config: GenerateConfig;
  };
}

describe("generateVisitBriefing (Gemini)", () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    mockGenerateContent.mockReset();
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.GEMINI_MODEL;
    loadModules();
  });

  afterEach(() => {
    jest.restoreAllMocks();

    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }

    if (originalModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalModel;
    }
  });

  it("fails with 503 when GEMINI_API_KEY is not configured", async () => {
    delete process.env.GEMINI_API_KEY;

    await expect(gemini.generateVisitBriefing("Pintar a sala")).rejects.toMatchObject({
      status: 503,
    });
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("rejects an empty description without calling the AI", async () => {
    await expect(gemini.generateVisitBriefing("   ")).rejects.toMatchObject({
      status: 422,
    });
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("requests structured JSON output and returns the validated content", async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify(briefingContent),
    });

    const result = await gemini.generateVisitBriefing("Trocar a bancada");

    expect(result).toEqual(briefingContent);

    const call = lastCall();

    expect(call.model).toBe("gemini-3.5-flash-lite");
    expect(call.contents).toContain("Trocar a bancada");
    expect(call.config.responseMimeType).toBe("application/json");
    expect(call.config.responseSchema?.required).toEqual([
      "summary",
      "likelyServices",
      "attentionPoints",
      "clientQuestions",
      "visitChecklist",
    ]);
    expect(call.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("uses GEMINI_MODEL when set", async () => {
    process.env.GEMINI_MODEL = "gemini-test-model";
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify(briefingContent),
    });

    await gemini.generateVisitBriefing("Pintar a sala");

    expect(lastCall().model).toBe("gemini-test-model");
  });

  it("truncates an oversized description before sending it", async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify(briefingContent),
    });

    await gemini.generateVisitBriefing("x".repeat(5000));

    expect(lastCall().contents.length).toBeLessThan(2500);
  });

  it("fails with 502 when the model returns no text or invalid JSON", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: undefined });

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 502 });

    mockGenerateContent.mockResolvedValueOnce({ text: "não é json" });

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 502 });
  });

  it("fails with 502 when the JSON does not match the briefing schema", async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({ summary: "", likelyServices: [] }),
    });

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 502 });
  });

  it("maps a Gemini 429 into a RateLimitError", async () => {
    mockGenerateContent.mockRejectedValue(
      new FakeApiError("quota exceeded", 429),
    );

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toBeInstanceOf(errors.RateLimitError);
  });

  it("maps Gemini auth errors into 503", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockGenerateContent.mockRejectedValue(
      new FakeApiError("invalid key", 401),
    );

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 503 });
  });

  it("maps a timeout into 504", async () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";
    mockGenerateContent.mockRejectedValue(timeout);

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 504 });
  });

  it("maps unexpected provider failures into 502", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockGenerateContent.mockRejectedValue(new Error("boom"));

    await expect(
      gemini.generateVisitBriefing("Pintar a sala"),
    ).rejects.toMatchObject({ status: 502 });
  });
});
