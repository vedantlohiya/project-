import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Loader2,
  ShieldAlert,
  CalendarClock,
} from "lucide-react";
import type { ProposedPlan } from "../../types/operations";
import {
  approveMastermindPlan,
  fetchMastermindPlans,
  generateMastermindPlan,
} from "../../lib/api";
import { formatINR } from "../../lib/format";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";

interface MastermindPanelProps {
  eventId: number;
  allocatedBudget: number;
  onPlanApproved: () => Promise<void>;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

export function MastermindPanel({
  eventId,
  allocatedBudget,
  onPlanApproved,
  onNotify,
}: MastermindPanelProps) {
  const [plans, setPlans] = useState<ProposedPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    setError(null);

    fetchMastermindPlans(eventId)
      .then((res) => {
        if (!cancelled) {
          setPlans(res);
          setSelectedPlanId(res[0]?.id ?? null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load Mastermind plans."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  async function handleGenerate(forceDemo = false) {
    if (generating) return;
    setGenerating(true);
    setError(null);
    try {
      const created = await generateMastermindPlan(eventId, forceDemo);
      setPlans((prev) => [created, ...prev]);
      setSelectedPlanId(created.id);
      onNotify("success", "Draft plan generated.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Plan generation failed.";
      setError(msg);
      onNotify("error", msg);
    } finally {
      setGenerating(false);
    }
  }

  async function handleApprove(planId: number) {
    if (approvingId !== null) return;
    setApprovingId(planId);
    setError(null);
    try {
      const res = await approveMastermindPlan(eventId, planId);
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.plan : p)));
      await onPlanApproved();
      onNotify(
        "success",
        `Plan approved: added ${res.tasks_added} tasks and ${res.budget_items_added} budget items.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to approve proposed plan.";
      setError(msg);
      onNotify("error", msg);
    } finally {
      setApprovingId(null);
    }
  }

  const activePlan =
    plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;
  const proposedBudgetTotal = activePlan
    ? activePlan.plan.budget_allocations.reduce((s, b) => s + b.planned_amount, 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Mastermind Header */}
      <div className="surface-card p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-editorial text-2xl leading-tight font-medium text-[#242722]">
          Mastermind Plan
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="accent"
            disabled={generating || approvingId !== null}
            onClick={() => handleGenerate(false)}
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Compass className="w-4 h-4" />
                Generate Draft Plan
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Generation Loading Experience */}
      {generating && (
        <div className="surface-card p-5 space-y-4 animate-panel">
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#242722]">
            <Loader2 className="w-4 h-4 text-[#D76543] animate-spin" />
            <span>Generating draft plan...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="h-20 rounded-[8px] skeleton-shimmer" />
            <div className="h-20 rounded-[8px] skeleton-shimmer" />
            <div className="h-20 rounded-[8px] skeleton-shimmer" />
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="border border-[#D76543] bg-[#F7E8E3] rounded-[9px] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#D76543] shrink-0 mt-0.5" />
            <div className="text-[13px] text-[#242722]">
              <span className="font-semibold">Generation Error:</span> {error}
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={generating}
            onClick={() => handleGenerate(true)}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Plan History Selector if > 1 */}
      {plans.length > 1 && !loadingList && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#787C73]">
            Drafts:
          </span>
          {plans.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPlanId(p.id)}
              className={`px-2.5 py-1 text-xs rounded-[6px] border transition-all cursor-pointer ${
                activePlan?.id === p.id
                  ? "bg-[#242722] text-[#FAF9F5] border-[#242722]"
                  : "bg-[#FAF9F5] text-[#53574F] border-[#DCD9D0] hover:border-[#242722]"
              }`}
            >
              Draft {plans.length - idx} · {p.status === "approved" ? "Approved" : "Pending"}
            </button>
          ))}
        </div>
      )}

      {/* Loading List Skeleton */}
      {loadingList ? (
        <div className="space-y-3">
          <div className="h-24 rounded-[9px] skeleton-shimmer" />
          <div className="h-48 rounded-[9px] skeleton-shimmer" />
        </div>
      ) : !activePlan ? (
        <EmptyState
          title="No plan generated yet"
          description="Generate a draft plan above to review tasks, budget allocations, and risks."
        />
      ) : (
        <div key={activePlan.id} className="animate-panel space-y-6">
          {/* Approval Banner */}
          <div
            className={`border rounded-[10px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-colors ${
              activePlan.status === "approved"
                ? "border-[#C9D1BE] bg-[#E9ECE4]/75"
                : "border-[#E5D0B1] bg-[#F6EDE0]/85"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={activePlan.status === "approved" ? "olive" : "ochre"}>
                {activePlan.status === "approved" ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approved
                  </>
                ) : (
                  "Pending Approval"
                )}
              </Badge>
              <span className="text-xs text-[#53574F]">
                {activePlan.status === "approved"
                  ? "Added to Tasks and Budget."
                  : "Review tasks and budget before approving."}
              </span>
            </div>

            {activePlan.status !== "approved" && (
              <Button
                variant="primary"
                disabled={approvingId === activePlan.id || generating}
                onClick={() => handleApprove(activePlan.id)}
              >
                {approvingId === activePlan.id ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Approving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Approve Plan
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Strategy */}
          <section className="surface-card p-5 space-y-2">
            <span className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-[#787C73]">
              Event Strategy
            </span>
            <p className="font-editorial text-[19px] leading-relaxed text-[#242722]">
              {activePlan.plan.event_strategy}
            </p>
          </section>

          {/* Proposed Tasks & Budget */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-7 surface-card overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DCD9D0] bg-[#ECE9E0]/50 flex items-center justify-between">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Proposed Tasks ({activePlan.plan.tasks.length})
                </h3>
                <span className="font-mono-num text-[11px] text-[#787C73]">
                  Owner &amp; Deadline
                </span>
              </div>
              <div className="divide-y divide-[#DCD9D0]">
                {activePlan.plan.tasks.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 sm:px-4 flex items-start justify-between gap-3 hover:bg-[#ECE9E0]/30 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="text-[13px] font-medium text-[#242722]">
                        {t.title}
                      </div>
                      {t.description && (
                        <p className="text-xs text-[#53574F]">{t.description}</p>
                      )}
                      <div className="text-[11px] text-[#787C73] pt-0.5">
                        {t.owner_role} · Due{" "}
                        <span className="font-mono-num">{t.deadline}</span>
                      </div>
                    </div>
                    <Badge
                      tone={
                        t.priority === "critical"
                          ? "burnt"
                          : t.priority === "high"
                            ? "ochre"
                            : "neutral"
                      }
                    >
                      {t.priority}
                    </Badge>
                  </div>
                ))}
              </div>
            </section>

            <section className="xl:col-span-5 surface-card overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DCD9D0] bg-[#ECE9E0]/50 flex items-center justify-between">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Proposed Budget
                </h3>
                <span
                  className={`font-mono-num text-xs font-medium ${
                    proposedBudgetTotal > allocatedBudget
                      ? "text-[#D76543]"
                      : "text-[#565E4A]"
                  }`}
                >
                  {formatINR(proposedBudgetTotal)} / {formatINR(allocatedBudget)}
                </span>
              </div>
              <div className="divide-y divide-[#DCD9D0]">
                {activePlan.plan.budget_allocations.map((b, idx) => {
                  const sharePct =
                    allocatedBudget > 0
                      ? Math.round((b.planned_amount / allocatedBudget) * 100)
                      : 0;
                  return (
                    <div key={idx} className="p-3.5 sm:px-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[13px] font-medium text-[#242722]">
                            {b.category}
                          </div>
                          {b.description && (
                            <p className="text-xs text-[#787C73]">{b.description}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-[13px] font-medium text-[#242722]">
                            {formatINR(b.planned_amount)}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#787C73]">
                            {sharePct}%
                          </div>
                        </div>
                      </div>
                      <div className="h-1 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#78816A] rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(sharePct, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Timeline & Risks */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-6 surface-card p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#DCD9D0] pb-2.5">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Preparation Timeline
                </h3>
                <CalendarClock className="w-4 h-4 text-[#787C73]" />
              </div>
              <ol className="relative border-l border-[#C9C5BA] ml-2 space-y-4">
                {activePlan.plan.preparation_timeline.map((step, idx) => (
                  <li key={idx} className="pl-4 relative text-[13px]">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[4.5px] top-1.5 w-2 h-2 rounded-full bg-[#242722]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#242722]">{step.phase_label}</span>
                      <span className="font-mono-num text-[11px] text-[#787C73] shrink-0">
                        {step.timeframe}
                      </span>
                    </div>
                    <p className="text-xs text-[#53574F] mt-0.5">{step.milestone}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section className="xl:col-span-6 surface-card p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#DCD9D0] pb-2.5">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Identified Risks &amp; Mitigations
                </h3>
                <ShieldAlert className="w-4 h-4 text-[#D76543]" />
              </div>
              <div className="space-y-3">
                {activePlan.plan.potential_risks.map((risk, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-[7px] bg-[#F4F2EC]/70 border border-[#DCD9D0] space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#242722]">
                        {risk.title}
                      </span>
                      <Badge
                        tone={
                          risk.severity === "critical" || risk.severity === "high"
                            ? "burnt"
                            : "ochre"
                        }
                      >
                        {risk.severity}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#53574F]">{risk.mitigation}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
