import { useEffect, useRef, useState } from "react";
import { X, ShieldCheck, ShieldX, Clock3, AlertCircle, ArrowUpRight } from "lucide-react";
import type { EventDetail } from "../../types/operations";
import { fetchEventDetail } from "../../lib/api";
import { formatINR, formatShortDate } from "../../lib/format";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";

interface EventBriefingDrawerProps {
  eventId: number | null;
  onClose: () => void;
  onOpenOverview?: (detail: EventDetail) => void;
}

type DrawerTab = "overview" | "budget" | "tasks" | "checks";

export function EventBriefingDrawer({
  eventId,
  onClose,
  onOpenOverview,
}: EventBriefingDrawerProps) {
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DrawerTab>("overview");
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (eventId === null) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveTab("overview");

    fetchEventDetail(eventId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load event briefing");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (eventId === null) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [eventId, onClose]);

  if (eventId === null) return null;

  return (
    <div
      className="animate-backdrop fixed inset-0 z-40 flex justify-end bg-[#242722]/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Event production briefing"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-right w-full max-w-2xl bg-[#F4F2EC] border-l border-[#DCD9D0] h-full flex flex-col"
        style={{ boxShadow: "var(--shadow-drawer)" }}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#FAF9F5] border-b border-[#DCD9D0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            {detail ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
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
                      <ShieldCheck className="w-3 h-3" />
                    ) : detail.summary.verification_status === "failed" ? (
                      <ShieldX className="w-3 h-3" />
                    ) : (
                      <Clock3 className="w-3 h-3" />
                    )}
                    {detail.summary.verification_status === "verified"
                      ? "Verified"
                      : detail.summary.verification_status === "failed"
                        ? "Failed"
                        : "Needs Review"}
                  </Badge>
                </div>
                <h2 className="font-editorial text-2xl font-medium text-[#242722] mt-1.5 truncate">
                  {detail.summary.name}
                </h2>
                <p className="text-xs text-[#53574F] mt-0.5">
                  {formatShortDate(detail.summary.event_date)} · {detail.summary.start_time}–
                  {detail.summary.end_time} · {detail.summary.venue_name}
                  {detail.summary.location &&
                  detail.summary.location !== detail.summary.venue_name
                    ? ` (${detail.summary.location})`
                    : ""}
                </p>
              </>
            ) : (
              <div className="space-y-2 py-1">
                <div className="h-3.5 w-24 rounded skeleton-shimmer" />
                <div className="h-6 w-64 rounded skeleton-shimmer" />
              </div>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close event briefing"
            className="p-2 rounded-[7px] border border-[#DCD9D0] bg-[#FAF9F5] text-[#53574F] hover:text-[#242722] hover:border-[#242722] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {detail && (
          <div className="px-5 sm:px-6 bg-[#FAF9F5] border-b border-[#DCD9D0] flex items-center gap-6 text-[13px] overflow-x-auto">
            {(
              [
                ["overview", "Overview"],
                ["budget", `Budget (${detail.budget_items.length})`],
                ["tasks", `Tasks (${detail.tasks.length})`],
                ["checks", `Checks (${detail.checks.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`py-2.5 border-b-2 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === key
                    ? "border-[#D76543] text-[#242722]"
                    : "border-transparent text-[#787C73] hover:text-[#242722]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {loading && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="h-20 rounded-[8px] skeleton-shimmer" />
                <div className="h-20 rounded-[8px] skeleton-shimmer" />
                <div className="h-20 rounded-[8px] skeleton-shimmer" />
              </div>
              <div className="h-28 rounded-[8px] skeleton-shimmer" />
              <div className="h-36 rounded-[8px] skeleton-shimmer" />
            </div>
          )}

          {error && (
            <div className="border border-[#D76543] bg-[#F7E8E3] rounded-[8px] p-4 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-[#D76543] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#242722]">Unable to load event</p>
                <p className="text-xs text-[#53574F] mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {detail && activeTab === "overview" && (
            <div key="overview" className="animate-panel space-y-5">
              <div className="surface-card grid grid-cols-3 divide-x divide-[#DCD9D0] overflow-hidden">
                <div className="p-3.5">
                  <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#787C73]">
                    Allocated
                  </span>
                  <div className="font-mono-num text-base font-medium text-[#242722] mt-1">
                    {formatINR(detail.summary.allocated_budget)}
                  </div>
                </div>
                <div className="p-3.5">
                  <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#787C73]">
                    Actual Spend
                  </span>
                  <div className="font-mono-num text-base font-medium text-[#242722] mt-1">
                    {formatINR(detail.summary.actual_expenditure)}
                  </div>
                </div>
                <div className="p-3.5">
                  <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#787C73]">
                    Attendance / Cap
                  </span>
                  <div className="font-mono-num text-base font-medium text-[#242722] mt-1">
                    {detail.summary.expected_attendees} /{" "}
                    {detail.summary.venue_capacity ?? "—"}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-mono-num text-[11px] uppercase tracking-wider text-[#787C73]">
                  Description
                </h3>
                <p className="text-[13px] leading-relaxed text-[#242722]">
                  {detail.description || "No description provided."}
                </p>
              </div>

              {detail.special_requirements && (
                <div className="border-t border-[#DCD9D0] pt-4 space-y-1.5">
                  <h3 className="font-mono-num text-[11px] uppercase tracking-wider text-[#787C73]">
                    Special Requirements
                  </h3>
                  <p className="text-[13px] text-[#53574F]">
                    {detail.special_requirements}
                  </p>
                </div>
              )}

              {onOpenOverview && (
                <div className="border-t border-[#DCD9D0] pt-4 flex justify-end">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onOpenOverview(detail)}
                  >
                    Open Workspace
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {detail && activeTab === "budget" && (
            <div key="budget" className="animate-panel">
              {detail.budget_items.length === 0 ? (
                <EmptyState
                  title="No budget line items yet"
                  description="No expenses or category allocations have been recorded for this event yet."
                />
              ) : (
                <div className="surface-card overflow-hidden">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/60 font-mono-num text-[11px] uppercase text-[#53574F]">
                        <th className="py-2.5 px-3.5 font-medium">Category</th>
                        <th className="py-2.5 px-3.5 font-medium text-right">Planned</th>
                        <th className="py-2.5 px-3.5 font-medium text-right">Actual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCD9D0]">
                      {detail.budget_items.map((b) => {
                        const over = b.actual_amount > b.planned_amount;
                        return (
                          <tr key={b.id} className="hover:bg-[#ECE9E0]/30 transition-colors">
                            <td className="py-2.5 px-3.5">
                              <div className="font-medium text-[#242722]">{b.category}</div>
                              <div className="text-[11px] text-[#787C73]">
                                {b.vendor}
                                {b.notes ? ` · ${b.notes}` : ""}
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono-num text-[#53574F]">
                              {formatINR(b.planned_amount)}
                            </td>
                            <td
                              className={`py-2.5 px-3.5 text-right font-mono-num font-medium ${
                                over ? "text-[#D76543]" : "text-[#242722]"
                              }`}
                            >
                              {formatINR(b.actual_amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {detail && activeTab === "tasks" && (
            <div key="tasks" className="animate-panel">
              {detail.tasks.length === 0 ? (
                <EmptyState
                  title="No tasks yet"
                  description="Tasks for this event have not been added or generated yet."
                />
              ) : (
                <div className="surface-card divide-y divide-[#DCD9D0] overflow-hidden">
                  {detail.tasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3.5 flex items-start justify-between gap-3 hover:bg-[#ECE9E0]/30 transition-colors"
                    >
                      <div>
                        <div className="text-[13px] font-medium text-[#242722]">
                          {t.title}
                        </div>
                        <div className="text-[11px] text-[#787C73] mt-0.5">
                          {t.owner} · {t.category} · Due{" "}
                          <span className="font-mono-num">{t.due_at}</span>
                        </div>
                      </div>
                      <Badge tone={t.status === "completed" ? "olive" : "ochre"}>
                        {t.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {detail && activeTab === "checks" && (
            <div key="checks" className="animate-panel">
              {detail.checks.length === 0 ? (
                <EmptyState
                  title="No verification checks yet"
                  description="Run verification to check capacity, budget, and readiness."
                />
              ) : (
                <div className="space-y-3">
                  {detail.checks.map((c) => (
                    <div
                      key={c.id}
                      className="surface-card p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            c.status === "passed"
                              ? "olive"
                              : c.severity === "critical"
                                ? "burnt"
                                : "ochre"
                          }
                        >
                          {c.status === "passed"
                            ? "Passed"
                            : c.severity === "critical"
                              ? "Critical"
                              : "Warning"}
                        </Badge>
                      </div>
                      <div className="text-[13px] font-medium text-[#242722]">
                        {c.title}
                      </div>
                      {c.explanation && (
                        <p className="text-xs text-[#53574F]">{c.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
