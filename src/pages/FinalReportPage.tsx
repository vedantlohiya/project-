import { useEffect, useState } from "react";
import { Printer, ShieldCheck, ShieldX, Clock3 } from "lucide-react";
import type { EventDetail, EventSummary } from "../types/operations";
import { fetchEventDetail } from "../lib/api";
import { formatINR, formatShortDate } from "../lib/format";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";

interface FinalReportPageProps {
  events: EventSummary[];
  onOpenEventWorkspace: (eventId: number) => void;
}

export function FinalReportPage({
  events,
  onOpenEventWorkspace,
}: FinalReportPageProps) {
  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 0);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const activeEvent = events.find((e) => e.id === selectedEventId) ?? events[0];

  useEffect(() => {
    if (!activeEvent) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setDetail(null);
    fetchEventDetail(activeEvent.id)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load the final report."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeEvent?.id, retryCount]);

  if (!activeEvent) {
    return (
      <EmptyState
        title="No events to report"
        description="Create and manage an event first to generate its final production report."
      />
    );
  }

  const totalPlanned = detail
    ? detail.budget_items.reduce((s, b) => s + b.planned_amount, 0)
    : 0;
  const totalActual = detail
    ? detail.budget_items.reduce((s, b) => s + b.actual_amount, 0)
    : 0;
  const variance = (detail?.summary.allocated_budget ?? 0) - totalActual;
  const completedTasks = detail
    ? detail.tasks.filter((t) => t.status === "completed").length
    : 0;
  const taskPct =
    detail && detail.tasks.length > 0
      ? Math.round((completedTasks / detail.tasks.length) * 100)
      : 0;
  const completedChecklist = detail
    ? detail.checklist_items.filter((c) => c.is_completed).length
    : 0;
  const openCriticalRisks = detail
    ? detail.checks.filter((c) => c.status === "failed" && !c.acknowledged).length
    : 0;
  const openWarnings = detail
    ? detail.checks.filter((c) => c.status === "warning" && !c.acknowledged).length
    : 0;
  const readinessScore = (() => {
    if (!detail) return 0;
    const budgetPart =
      detail.summary.allocated_budget > 0 && totalActual > detail.summary.allocated_budget
        ? 55
        : detail.budget_items.length > 0
          ? 95
          : 60;
    const checklistPart =
      detail.checklist_items.length > 0
        ? Math.round((completedChecklist / detail.checklist_items.length) * 100)
        : 50;
    const safetyPart = Math.max(0, 100 - openCriticalRisks * 30 - openWarnings * 10);
    return Math.round((budgetPart + taskPct + checklistPart + safetyPart) / 4);
  })();

  const takeaways: string[] = [];
  if (detail) {
    if (totalActual > detail.summary.allocated_budget) {
      takeaways.push(
        `Actual spend exceeded budget by ${formatINR(
          totalActual - detail.summary.allocated_budget
        )}. Lock vendor quotes earlier to prevent overruns.`
      );
    } else if (detail.budget_items.length > 0) {
      takeaways.push(
        `Spend stayed within budget with ${formatINR(variance)} remaining.`
      );
    }
    const blockedCount = detail.tasks.filter((t) => t.status === "blocked").length;
    if (blockedCount > 0) {
      takeaways.push(
        `${blockedCount} ${blockedCount === 1 ? "task remains" : "tasks remain"} blocked and require resolution before closeout.`
      );
    }
    if (detail.summary.verification_status === "failed") {
      takeaways.push(
        "Resolve critical capacity or budget findings before final sign-off."
      );
    } else if (detail.summary.verification_status === "verified") {
      takeaways.push("All pre-event verification checks passed.");
    }
  }

  return (
    <div className="animate-panel space-y-7">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#DCD9D0] pb-5">
        <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.08] font-normal text-[#242722]">
          Final Report
        </h1>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            aria-label="Select event for final report"
            value={activeEvent.id}
            onChange={(e) => setSelectedEventId(Number(e.target.value))}
            className="h-9 px-3 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722]"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => onOpenEventWorkspace(activeEvent.id)}
          >
            Open Workspace
          </Button>

          <Button size="sm" variant="primary" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </Button>
        </div>
      </header>

      {loading ? (
        <div className="space-y-4">
          <div className="h-32 rounded-[8px] skeleton-shimmer" />
          <div className="h-48 rounded-[8px] skeleton-shimmer" />
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="surface-card flex flex-col items-start gap-3 p-5 text-sm text-[#4D5149]"
        >
          <p>Unable to load the final report: {loadError}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </Button>
        </div>
      ) : !detail ? (
        <EmptyState
          title="Report details unavailable"
          description="Select an event and try loading its report again."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Retry
            </Button>
          }
        />
      ) : (
        <div className="space-y-7">
          {/* Event Overview Banner */}
          <section className="surface-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{detail.summary.event_type}</Badge>
              </div>
              <h2 className="font-editorial text-2xl font-medium text-[#242722] mt-1.5">
                {detail.summary.name}
              </h2>
              <p className="text-xs text-[#4D5149] mt-1">
                {formatShortDate(detail.summary.event_date)} · {detail.summary.start_time}–
                {detail.summary.end_time} · {detail.summary.venue_name}
              </p>
            </div>

            <div className="flex flex-col items-start md:items-end gap-1">
              <Badge
                tone={
                  detail.summary.verification_status === "verified"
                    ? "olive"
                    : detail.summary.verification_status === "failed"
                      ? "burnt"
                      : "ochre"
                }
              >
                {detail.summary.verification_status === "verified" ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : detail.summary.verification_status === "failed" ? (
                  <ShieldX className="w-3.5 h-3.5" />
                ) : (
                  <Clock3 className="w-3.5 h-3.5" />
                )}
                {detail.summary.verification_status === "verified"
                  ? "Verified"
                  : detail.summary.verification_status === "failed"
                    ? "Failed"
                    : "Needs Review"}
              </Badge>
            </div>
          </section>

          {/* Summary KPI Strip */}
          <section className="surface-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DCD9D0] overflow-hidden">
            <div className="p-4">
              <span className="font-mono-num text-[11px] uppercase text-[#62665E]">
                Budget
              </span>
              <div className="font-mono-num text-2xl font-medium text-[#242722] mt-1">
                {formatINR(detail.summary.allocated_budget)}
              </div>
            </div>
            <div className="p-4 border-l border-[#DCD9D0] lg:border-l-0">
              <span className="font-mono-num text-[11px] uppercase text-[#62665E]">
                Actual Spend
              </span>
              <div
                className={`font-mono-num text-2xl font-medium mt-1 ${
                  totalActual > detail.summary.allocated_budget
                    ? "text-[#D76543]"
                    : "text-[#242722]"
                }`}
              >
                {formatINR(totalActual)}
              </div>
              <p className="text-[11px] text-[#62665E] mt-1 font-mono-num">
                Planned: {formatINR(totalPlanned)}
              </p>
            </div>
            <div className="p-4">
              <span className="font-mono-num text-[11px] uppercase text-[#62665E]">
                Tasks
              </span>
              <div className="font-mono-num text-2xl font-medium text-[#242722] mt-1">
                {completedTasks}/{detail.tasks.length} ({taskPct}%)
              </div>
            </div>
            <div className="p-4 border-l border-[#DCD9D0] lg:border-l-0">
              <span className="font-mono-num text-[11px] uppercase text-[#62665E]">
                Checklist
              </span>
              <div className="font-mono-num text-2xl font-medium text-[#242722] mt-1">
                {completedChecklist}/{detail.checklist_items.length}
              </div>
            </div>
          </section>

          {/* Executive Readiness & Risk Summary Strip (Print-Ready) */}
          <section className="surface-card p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4 break-inside-avoid">
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[#62665E] block">
                  Overall Readiness
                </span>
                <span className="font-mono-num text-sm font-semibold text-[#242722]">
                  {readinessScore}%
                </span>
              </div>
              <div className="border-l border-[#DCD9D0] pl-5">
                <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[#62665E] block">
                  Open Risk Findings
                </span>
                <span
                  className={`font-mono-num text-sm font-semibold ${
                    openCriticalRisks > 0 ? "text-[#D76543]" : "text-[#565E4A]"
                  }`}
                >
                  {openCriticalRisks} critical · {openWarnings} warnings
                </span>
              </div>
              {detail.weather_contingency && (
                <div className="border-l border-[#DCD9D0] pl-5">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[#62665E] block">
                    Weather Exposure
                  </span>
                  <span className="font-mono-num text-sm font-medium text-[#242722] capitalize">
                    {detail.weather_contingency.risk_level} ({detail.weather_contingency.rain_probability_pct}% rain)
                  </span>
                </div>
              )}
              <div className="border-l border-[#DCD9D0] pl-5">
                <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[#62665E] block">
                  Budget Buffer
                </span>
                <span
                  className={`font-mono-num text-sm font-semibold ${
                    variance < 0 ? "text-[#D76543]" : "text-[#565E4A]"
                  }`}
                >
                  {variance >= 0 ? `+${formatINR(variance)}` : formatINR(variance)}
                </span>
              </div>
            </div>
            <span className="font-mono-num text-[11px] text-[#62665E]">
              {detail.summary.expected_attendees} expected
              {detail.summary.venue_capacity !== null
                ? ` / ${detail.summary.venue_capacity} venue cap`
                : ""}
            </span>
          </section>

          {/* Planned vs Actual Expenses Table */}
          <section className="space-y-3">
            <h3 className="font-editorial text-xl font-medium text-[#242722] border-b border-[#DCD9D0] pb-2">
              Budget vs Actual
            </h3>
            {detail.budget_items.length === 0 ? (
              <EmptyState
                title="No expenses recorded"
                description="Add budget items in Event Workspace to view variance."
              />
            ) : (
              <div className="surface-card overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/60 font-mono-num text-[11px] uppercase text-[#53574F]">
                      <th className="py-3 px-5 font-medium">Category</th>
                      <th className="py-3 px-5 font-medium text-right">Planned</th>
                      <th className="py-3 px-5 font-medium text-right">Actual</th>
                      <th className="py-3 px-5 font-medium text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCD9D0]">
                    {detail.budget_items.map((b) => {
                      const diff = b.planned_amount - b.actual_amount;
                      return (
                        <tr key={b.id}>
                          <td className="py-3.5 px-5">
                            <div className="font-medium text-[#242722]">{b.category}</div>
                            {(b.notes || b.vendor) && (
                              <div className="text-xs text-[#62665E] mt-0.5">
                                {b.notes || b.vendor}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-num text-[#53574F]">
                            {formatINR(b.planned_amount)}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-num font-medium text-[#242722]">
                            {formatINR(b.actual_amount)}
                          </td>
                          <td
                            className={`py-3.5 px-5 text-right font-mono-num ${
                              diff < 0 ? "text-[#D76543]" : "text-[#565E4A]"
                            }`}
                          >
                            {diff >= 0 ? `+${formatINR(diff)}` : formatINR(diff)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Verification Results & Takeaways */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="surface-card p-5 sm:p-6 space-y-3">
              <h3 className="font-editorial text-xl font-medium text-[#242722] border-b border-[#DCD9D0] pb-2">
                Verification Results
              </h3>
              {detail.checks.length === 0 ? (
                <p className="text-xs text-[#62665E]">
                  Verification has not been run for this event yet.
                </p>
              ) : (
                <div className="divide-y divide-[#DCD9D0]">
                  {detail.checks.map((c) => (
                    <div
                      key={c.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
                    >
                      <span className="font-medium text-[#242722] leading-snug">
                        {c.title}
                      </span>
                      <Badge
                        tone={
                          c.status === "passed"
                            ? "olive"
                            : c.severity === "critical"
                              ? "burnt"
                              : "ochre"
                        }
                        className="shrink-0"
                      >
                        {c.status === "passed"
                          ? "Passed"
                          : c.status === "failed"
                            ? "Failed"
                            : "Warning"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="surface-card p-5 sm:p-6 space-y-3">
              <h3 className="font-editorial text-xl font-medium text-[#242722] border-b border-[#DCD9D0] pb-2">
                Key Takeaways
              </h3>
              {takeaways.length === 0 ? (
                <p className="text-xs text-[#62665E]">
                  No operational data recorded yet.
                </p>
              ) : (
                <ul className="space-y-2.5 text-[13px] text-[#242722] list-disc pl-5">
                  {takeaways.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
