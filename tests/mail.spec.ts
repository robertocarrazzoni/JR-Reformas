import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

type SendEmailResult =
  | { data: { id: string }; error: null }
  | {
      data: null;
      error: { name: string; message: string; statusCode: number };
    };

const mockSend = jest.fn<(...args: unknown[]) => Promise<SendEmailResult>>();

type MailModule = typeof import("@/lib/mail");

let sendPasswordResetEmail: MailModule["sendPasswordResetEmail"];

function loadMailModule() {
  jest.resetModules();
  jest.doMock("resend", () => ({
    Resend: jest.fn(() => ({ emails: { send: mockSend } })),
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/lib/mail") as MailModule;
}

describe("sendPasswordResetEmail", () => {
  const originalKey = process.env.RESEND_API_KEY;
  const originalFrom = process.env.EMAIL_FROM;
  const originalAppUrl = process.env.APP_URL;

  beforeEach(() => {
    mockSend.mockReset();
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "JR Santana <nao-responda@example.com>";
    process.env.APP_URL = "https://jr-reformas.vercel.app";
    ({ sendPasswordResetEmail } = loadMailModule());
  });

  afterEach(() => {
    jest.restoreAllMocks();

    if (originalKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalKey;
    }

    if (originalFrom === undefined) {
      delete process.env.EMAIL_FROM;
    } else {
      process.env.EMAIL_FROM = originalFrom;
    }

    if (originalAppUrl === undefined) {
      delete process.env.APP_URL;
    } else {
      process.env.APP_URL = originalAppUrl;
    }
  });

  it("sends the reset email with the configured sender and reset link", async () => {
    mockSend.mockResolvedValue({ data: { id: "email_123" }, error: null });

    await expect(
      sendPasswordResetEmail("cliente@example.com", "token-abc"),
    ).resolves.toBeUndefined();

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "JR Santana <nao-responda@example.com>",
        to: "cliente@example.com",
        subject: "Recuperação de Senha - JR Reformas",
        html: expect.stringContaining(
          "https://jr-reformas.vercel.app/redefinir-senha?token=token-abc",
        ),
      }),
    );
  });

  it("logs and throws when Resend returns an API error without rejecting", async () => {
    const apiError = {
      name: "validation_error",
      message:
        "You can only send testing emails to your own email address (dono@example.com).",
      statusCode: 403,
    };
    mockSend.mockResolvedValue({ data: null, error: apiError });
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(
      sendPasswordResetEmail("cliente@example.com", "token-abc"),
    ).rejects.toThrow("Falha ao enviar e-mail de recuperação de senha");

    expect(consoleError).toHaveBeenCalledWith(
      "Resend recusou o envio do e-mail de recuperação:",
      apiError,
    );
  });

  it("logs and throws when the Resend call rejects", async () => {
    const networkError = new Error("network down");
    mockSend.mockRejectedValue(networkError);
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(
      sendPasswordResetEmail("cliente@example.com", "token-abc"),
    ).rejects.toThrow("Falha ao enviar e-mail de recuperação de senha");

    expect(consoleError).toHaveBeenCalledWith(
      "Erro ao enviar e-mail de recuperação:",
      networkError,
    );
  });

  it("logs and does not call Resend when RESEND_API_KEY is missing", async () => {
    delete process.env.RESEND_API_KEY;
    ({ sendPasswordResetEmail } = loadMailModule());
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(
      sendPasswordResetEmail("cliente@example.com", "token-abc"),
    ).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("RESEND_API_KEY não configurada"),
    );
    expect(mockSend).not.toHaveBeenCalled();
  });
});
