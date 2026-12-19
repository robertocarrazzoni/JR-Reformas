import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import { NextRequest } from "next/server";
import { RateLimitError } from "@/lib/errors";
import { mockCookieStore } from "./helpers/cookies";
import { disconnectDatabase, resetDatabase } from "./helpers/db";
import {
  createAppointment,
  createSlot,
  createUser,
} from "./helpers/factories";
import { signTestToken } from "./helpers/auth";
import { jsonRequest, plainRequest } from "./helpers/request";

jest.mock("next/headers", () => ({
  cookies: async () => mockCookieStore,
}));

const mockGenerateVisitBriefing = jest.fn();

jest.mock("@/lib/ai/gemini", () => ({
  generateVisitBriefing: (...args: unknown[]) =>
    mockGenerateVisitBriefing(...args),
  briefingModelName: () => "gemini-test",
}));

import { POST as generateBriefingRoute } from "@/app/api/admin/appointments/[id]/briefing/route";
import { GET as getAppointmentsRoute } from "@/app/api/appointments/route";

const briefingContent = {
  summary: "Reforma de cozinha com troca de bancada.",
  likelyServices: ["Reformas residenciais"],
  attentionPoints: ["Verificar ponto de água"],
  clientQuestions: ["Qual a metragem?"],
  visitChecklist: ["Trena"],
};

function briefingRequest(body?: unknown) {
  return body === undefined
    ? plainRequest("/api/admin/appointments/1/briefing", { method: "POST" })
    : jsonRequest("/api/admin/appointments/1/briefing", body, {
        method: "POST",
      });
}

describe("POST /api/admin/appointments/[id]/briefing", () => {
  beforeEach(async () => {
    mockCookieStore.reset();
    mockGenerateVisitBriefing.mockReset();
    mockGenerateVisitBriefing.mockResolvedValue(briefingContent);
    await resetDatabase();
  });

  afterAll(disconnectDatabase);

  async function setup() {
    const admin = await createUser({ role: "ADMIN" });
    const customer = await createUser();
    const slot = await createSlot();
    const appointment = await createAppointment({
      customerId: customer.id,
      slotId: slot.id,
      description: "Quero trocar a bancada da cozinha",
    });

    return { admin, customer, appointment };
  }

  it("returns 401 without a session", async () => {
    const { appointment } = await setup();

    const response = await generateBriefingRoute(briefingRequest(), {
      params: Promise.resolve({ id: appointment.id }),
    });

    expect(response.status).toBe(401);
    expect(mockGenerateVisitBriefing).not.toHaveBeenCalled();
  });

  it("returns 403 for a customer", async () => {
    const { customer, appointment } = await setup();

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: customer.id, role: "CUSTOMER" }),
    );

    const response = await generateBriefingRoute(briefingRequest(), {
      params: Promise.resolve({ id: appointment.id }),
    });

    expect(response.status).toBe(403);
    expect(mockGenerateVisitBriefing).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown appointment", async () => {
    const { admin } = await setup();

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: admin.id, role: "ADMIN" }),
    );

    const response = await generateBriefingRoute(briefingRequest(), {
      params: Promise.resolve({ id: "missing-id" }),
    });

    expect(response.status).toBe(404);
  });

  it("returns 400 for an invalid body", async () => {
    const { admin, appointment } = await setup();

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: admin.id, role: "ADMIN" }),
    );

    const invalidType = await generateBriefingRoute(
      briefingRequest({ force: "yes" }),
      { params: Promise.resolve({ id: appointment.id }) },
    );

    expect(invalidType.status).toBe(400);

    const invalidJson = await generateBriefingRoute(
      new NextRequest(
        `http://localhost/api/admin/appointments/${appointment.id}/briefing`,
        { method: "POST", body: "{oops" },
      ),
      { params: Promise.resolve({ id: appointment.id }) },
    );

    expect(invalidJson.status).toBe(400);
    expect(mockGenerateVisitBriefing).not.toHaveBeenCalled();
  });

  it("generates the briefing for an admin and returns the serialized DTO", async () => {
    const { admin, appointment } = await setup();

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: admin.id, role: "ADMIN" }),
    );

    const response = await generateBriefingRoute(
      briefingRequest({ force: true }),
      { params: Promise.resolve({ id: appointment.id }) },
    );

    expect(response.status).toBe(200);

    const body = await response.json();

    expect(body).toMatchObject({
      appointmentId: appointment.id,
      ...briefingContent,
      model: "gemini-test",
      promptVersion: "v1",
    });
    expect(typeof body.createdAt).toBe("string");
  });

  it("maps an AI quota error to 429 with Retry-After", async () => {
    const { admin, appointment } = await setup();

    mockGenerateVisitBriefing.mockRejectedValueOnce(
      new RateLimitError("Limite gratuito da IA atingido.", 60),
    );
    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: admin.id, role: "ADMIN" }),
    );

    const response = await generateBriefingRoute(briefingRequest(), {
      params: Promise.resolve({ id: appointment.id }),
    });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("includes the briefing only in the admin appointment listing", async () => {
    const { admin, customer, appointment } = await setup();

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: admin.id, role: "ADMIN" }),
    );

    await generateBriefingRoute(briefingRequest(), {
      params: Promise.resolve({ id: appointment.id }),
    });

    const adminResponse = await getAppointmentsRoute();
    const adminList = await adminResponse.json();

    expect(adminList).toHaveLength(1);
    expect(adminList[0].briefing).toMatchObject({
      appointmentId: appointment.id,
      summary: briefingContent.summary,
    });

    mockCookieStore.seed(
      "token",
      await signTestToken({ sub: customer.id, role: "CUSTOMER" }),
    );

    const customerResponse = await getAppointmentsRoute();
    const customerList = await customerResponse.json();

    expect(customerList).toHaveLength(1);
    expect(customerList[0].briefing).toBeNull();
  });
});
