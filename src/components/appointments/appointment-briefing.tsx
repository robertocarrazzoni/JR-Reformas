"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  CircleHelp,
  ListChecks,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch, getErrorMessage } from "@/lib/api";
import type { AppointmentBriefingDTO } from "@/lib/api-types";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

interface AppointmentBriefingProps {
  appointmentId: string;
  briefing?: AppointmentBriefingDTO | null;
  onUpdated?: () => void;
}

function BriefingBulletList({
  title,
  icon: Icon,
  items,
  check = false,
}: {
  title: string;
  icon: typeof AlertTriangle;
  items: string[];
  check?: boolean;
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
        <Icon className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" />
        {title}
      </h4>
      <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-ink-700">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-2">
            {check ? (
              <span
                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-sm border border-gold-500"
                aria-hidden="true"
              />
            ) : (
              <span
                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold-500"
                aria-hidden="true"
              />
            )}
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Seção do painel admin para gerar e ler o briefing da obra feito pela IA.
 * Só renderize para ADMIN: o endpoint devolve 403 para clientes.
 */
export function AppointmentBriefing({
  appointmentId,
  briefing,
  onUpdated,
}: AppointmentBriefingProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const contentId = `briefing-${appointmentId}`;

  async function generate(force: boolean) {
    setLoading(true);

    try {
      await apiFetch<AppointmentBriefingDTO>(
        `/api/admin/appointments/${appointmentId}/briefing`,
        {
          method: "POST",
          json: force ? { force: true } : {},
        },
      );
      toast({
        title: force ? "Briefing atualizado" : "Briefing gerado",
        description: "O resumo da obra está disponível no agendamento.",
        variant: "success",
      });
      setOpen(true);
      onUpdated?.();
    } catch (error) {
      toast({
        title: "Não foi possível gerar o briefing",
        description: getErrorMessage(error),
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-label="Briefing da obra gerado por IA"
      className="border-t border-ink-900/10 px-5 py-4 sm:px-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gold-50 text-gold-600">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink-950">Briefing da IA</p>
            <p className="text-xs text-ink-500">
              {briefing
                ? "Resumo da obra e checklist para a visita técnica."
                : "Gere um resumo do que precisa ser feito antes da visita."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {!briefing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void generate(false)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {loading ? "Gerando..." : "Gerar briefing com IA"}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={open}
                aria-controls={contentId}
                onClick={() => setOpen((value) => !value)}
              >
                {open ? "Ocultar briefing" : "Ver briefing"}
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform",
                    open && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={loading}
                onClick={() => void generate(true)}
              >
                Gerar novamente
              </Button>
            </>
          )}
        </div>
      </div>

      {briefing && open ? (
        <div
          id={contentId}
          className="mt-4 space-y-4 rounded-xl border border-gold-400/25 bg-cream-50 p-4"
        >
          <p className="text-sm leading-relaxed text-ink-700">
            {briefing.summary}
          </p>

          {briefing.likelyServices.length > 0 ? (
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                <Wrench className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" />
                Serviços prováveis
              </h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {briefing.likelyServices.map((service) => (
                  <Badge key={service} variant="gold">
                    {service}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          <BriefingBulletList
            title="Pontos de atenção"
            icon={AlertTriangle}
            items={briefing.attentionPoints}
          />
          <BriefingBulletList
            title="Perguntas para o cliente"
            icon={CircleHelp}
            items={briefing.clientQuestions}
          />
          <BriefingBulletList
            title="Checklist da visita"
            icon={ListChecks}
            items={briefing.visitChecklist}
            check
          />

          <p className="border-t border-ink-900/10 pt-3 text-xs text-ink-400">
            Conteúdo gerado por IA a partir da descrição da obra. Pode conter
            imprecisões — confirme com o cliente durante a visita. Atualizado em{" "}
            {formatDateTime(briefing.updatedAt)}.
          </p>
        </div>
      ) : null}
    </section>
  );
}
