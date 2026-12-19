-- CreateTable
CREATE TABLE "AppointmentBriefing" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "likelyServices" TEXT[],
    "attentionPoints" TEXT[],
    "clientQuestions" TEXT[],
    "visitChecklist" TEXT[],
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentBriefing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentBriefing_appointmentId_key" ON "AppointmentBriefing"("appointmentId");

-- AddForeignKey
ALTER TABLE "AppointmentBriefing" ADD CONSTRAINT "AppointmentBriefing_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
