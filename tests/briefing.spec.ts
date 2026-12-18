import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import type { AuthenticatedUser } from "@/lib/auth";
import { AppError, RateLimitError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  BRIEFING_RATE_LIMIT,
  generateBriefingService,
} from "@/services/briefingService";
import { disconnectDatabase, resetDatabase } from "./helpers/db";
import {
  createAppointment,
  createSlot,
  createUser,
} from "./helpers/factories";

const mockGenerateVisitBriefing = jest.fn();

jest.mock("@/lib/ai/gemini", () => ({
  generateVisitBriefing: (...args: unknown[]) =>
    mockGenerateVisitBriefing(...args),
  briefingModelName: () => "gemini-test",
}));

const briefingContent = {
  summary: "Reforma de cozinha com troca de bancada e pintura.",
  likelyServices: ["Reformas residenciais", "Acabamentos"],
  attentionPoints: ["Verificar ponto de água antes da troca"],
  clientQuestions: ["Qual a metragem da bancada?"],
  visitChecklist: ["Trena", "Câmera"],
};

const adminActor: AuthenticatedUser = { userId: "admin-1", role: "ADMIN" };
const customerActor: AuthenticatedUser = {
  userId: "customer-1",
  role: "CUSTOMER",
};

async function setupAppointment(description = "Quero trocar a bancada") {
  const customer = await createUser({ name: "Maria Cliente" });
  const slot = await createSlot();
  const appointment = await createAppointment({
    customerId: customer.id,
    slotId: slot.id,
    description,
  });

  return { customer, appointment };
}

describe("briefingService", () => {
  beforeEach(async () => {
    mockGenerateVisitBriefing.mockReset();
    mockGenerateVisitBriefing.mockResolvedValue(briefingContent);
    await resetDatabase();
  });

  afterAll(disconnectDatabase);

  it("generates and persists the briefing from the appointment description", async () => {
    const { appointment } = await setupAppointment("Trocar a bancada da cozinha");

    const briefing = await generateBriefingService(
      appointment.id,
      adminActor,
    );

    expect(mockGenerateVisitBriefing).toHaveBeenCalledTimes(1);
    expect(mockGenerateVisitBriefing).toHaveBeenCalledWith(
      "Trocar a bancada da cozinha",
    );
    expect(briefing).toMatchObject({
      appointmentId: appointment.id,
      ...briefingContent,
      model: "gemini-test",
      promptVersion: "v1",
    });

    const stored = await prisma.appointmentBriefing.findUnique({
      where: { appointmentId: appointment.id },
    });

    expect(stored).not.toBeNull();
    expect(stored?.summary).toBe(briefingContent.summary);
  });

  it("never sends the address, notes or customer data to the AI", async () => {
    const { customer, appointment } = await setupAppointment("Pintar a sala");

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        address: "Rua Secreta, 42",
        notes: "Ligar antes pelo telefone 11 99999-0000",
      },
    });

    await generateBriefingService(appointment.id, adminActor);

    const [sentDescription] = mockGenerateVisitBriefing.mock.calls[0] as [
      string,
    ];

    expect(sentDescription).toBe("Pintar a sala");
    expect(sentDescription).not.toContain("Rua Secreta");
    expect(sentDescription).not.toContain("99999");
    expect(sentDescription).not.toContain(customer.name);
    expect(sentDescription).not.toContain(customer.email);
  });

  it("is idempotent by default and does not call the AI again", async () => {
    const { appointment } = await setupAppointment();

    const first = await generateBriefingService(appointment.id, adminActor);
    const second = await generateBriefingService(appointment.id, adminActor);

    expect(mockGenerateVisitBriefing).toHaveBeenCalledTimes(1);
    expect(second.id).toBe(first.id);
  });

  it("regenerates and updates the stored briefing when force is true", async () => {
    const { appointment } = await setupAppointment();
    const first = await generateBriefingService(appointment.id, adminActor);

    mockGenerateVisitBriefing.mockResolvedValueOnce({
      ...briefingContent,
      summary: "Resumo atualizado",
    });

    const updated = await generateBriefingService(appointment.id, adminActor, {
      force: true,
    });

    expect(mockGenerateVisitBriefing).toHaveBeenCalledTimes(2);
    expect(updated.id).toBe(first.id);
    expect(updated.summary).toBe("Resumo atualizado");

    const stored = await prisma.appointmentBriefing.findUnique({
      where: { appointmentId: appointment.id },
    });

    expect(stored?.summary).toBe("Resumo atualizado");
  });

  it("rejects non-admin actors without touching the AI", async () => {
    const { appointment, customer } = await setupAppointment();

    await expect(
      generateBriefingService(appointment.id, {
        ...customerActor,
        userId: customer.id,
      }),
    ).rejects.toMatchObject({ message: "Acesso proibido", status: 403 });

    expect(mockGenerateVisitBriefing).not.toHaveBeenCalled();
  });

  it("returns 404 when the appointment does not exist", async () => {
    await expect(
      generateBriefingService("missing-id", adminActor),
    ).rejects.toMatchObject({ message: "Agendamento não encontrado", status: 404 });
  });

  it("does not persist anything when the AI fails", async () => {
    const { appointment } = await setupAppointment();

    mockGenerateVisitBriefing.mockRejectedValueOnce(
      new AppError("Não foi possível gerar o briefing agora", 502),
    );

    await expect(
      generateBriefingService(appointment.id, adminActor),
    ).rejects.toBeInstanceOf(AppError);

    const count = await prisma.appointmentBriefing.count();

    expect(count).toBe(0);
  });

  it("rate limits generation attempts per admin", async () => {
    const { appointment } = await setupAppointment();

    for (let attempt = 0; attempt < BRIEFING_RATE_LIMIT; attempt += 1) {
      await generateBriefingService(appointment.id, adminActor, {
        force: true,
      });
    }

    await expect(
      generateBriefingService(appointment.id, adminActor, { force: true }),
    ).rejects.toBeInstanceOf(RateLimitError);

    expect(mockGenerateVisitBriefing).toHaveBeenCalledTimes(
      BRIEFING_RATE_LIMIT,
    );
  });
});
