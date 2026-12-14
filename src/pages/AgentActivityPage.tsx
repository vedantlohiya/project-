import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Wrench,
  X,
} from "lucide-react";
import type {
  AgentActivityItem,
  EventDetail,
  EventSummary,
} from "../types/operations";
import { fetchAllActivity, fetchEventDetail } from "../lib/api";
import { formatRelativeTimestamp } from "../lib/format";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";

interface AgentActivityPageProps {
  events: EventSummary[];
  onOpenEventWorkspace: (eventId: number) => void;
}

const agentTone: Record<string, "ink" | "olive" | "burnt"> = {
  Mastermind: "ink",
  Workhorse: "olive",
  "Devil's Advocate": "burnt",
};

export function AgentActivityPage({
  events,
  onOpenEventWorkspace,
}: AgentActivityPageProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>(
    events[0] ? String(events[0].id) : "all"
  );
  const [selectedAgent, setSelectedAgent] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [items, setItems] = useState<AgentActivityItem[]>([]);
  const [focusEvent, setFocusEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const primaryEventId =
    selectedEventId === "all" ? events[0]?.id : Number(selectedEventId);

  async function loadWarRoom() {
    setLoading(true);
    setError(null);
    try {
      const filterEventId =
        selectedEventId === "all" ? undefined : Number(selectedEventId);
      const agent = selectedAgent === "all" ? undefined : selectedAgent;
      const [rows, detail] = await Promise.all([
        fetchAllActivity(filterEventId, agent),
        primaryEventId ? fetchEventDetail(primaryEventId) : Promise.resolve(null),
      ]);
      setItems(rows);
      setFocusEvent(detail);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load war room.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWarRoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId, selectedAgent, primaryEventId]);

  const eventNames = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev.name])),
    [events]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((entry) => {
      const evName = entry.event_name || eventNames.get(entry.event_id) || "";
      const hay = `${entry.agent_name} ${entry.action_summary} ${entry.detail ?? ""} ${evName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchQuery, eventNames]);

  // Compute transparent local metrics for each agent from actual workspace state
  const agentStats = useMemo(() => {
    const ev = focusEvent;
    const tasksTotal = ev?.tasks.length ?? 0;
    const tasksDone =
      ev?.tasks.filter((t) => t.status === "completed").length ?? 0;
    const taskPct = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : 0;

    const checksTotal = ev?.checks.length ?? 0;
    const checksPassed =
      ev?.checks.filter((c) => c.status === "passed" || c.acknowledged).length ?? 0;
    const openFailures =
      ev?.checks.filter((c) => c.status === "failed" && !c.acknowledged) ?? [];
    const openWarnings =
      ev?.checks.filter((c) => c.status === "warning" && !c.acknowledged) ?? [];
    const auditPct =
      checksTotal > 0 ? Math.round((checksPassed / checksTotal) * 100) : 100;

    const budgetLines = ev?.budget_items.length ?? 0;
    const planPct =
      budgetLines > 0 && tasksTotal > 0 ? 100 : budgetLines > 0 || tasksTotal > 0 ? 60 : 20;

    const lastByAgent = (name: string) =>
      items.find((a) => a.agent_name === name)?.created_at ?? null;

    const correctionCycleActive = openFailures.length > 0;

    return {
      mastermind: {
        status: planPct === 100 ? "Plan Locked" : "Drafting",
        tone: (planPct === 100 ? "olive" : "ochre") as "olive" | "ochre" | "burnt",
        progress: planPct,
        metric: `${budgetLines} budget lines · ${ev?.milestones.length ?? 0} milestones`,
        lastRun: lastByAgent("Mastermind"),
      },
      workhorse: {
        status:
          taskPct === 100 && tasksTotal > 0
            ? "Complete"
            : ev?.tasks.some((t) => t.status === "blocked")
              ? "Blocked Task"
              : "Executing",
        tone: (taskPct === 100 && tasksTotal > 0
          ? "olive"
          : ev?.tasks.some((t) => t.status === "blocked")
            ? "burnt"
            : "ochre") as "olive" | "ochre" | "burnt",
        progress: taskPct,
        metric: `${tasksDone}/${tasksTotal} tasks · ${
          ev?.checklist_items.filter((c) => c.is_completed).length ?? 0
        }/${ev?.checklist_items.length ?? 0} checklist`,
        lastRun: lastByAgent("Workhorse"),
      },
      advocate: {
        status:
          openFailures.length > 0
            ? "Correction Required"
            : openWarnings.length > 0
              ? "Warnings Open"
              : "Audit Verified",
        tone: (openFailures.length > 0
          ? "burnt"
          : openWarnings.length > 0
            ? "ochre"
            : "olive") as "olive" | "ochre" | "burnt",
        progress: auditPct,
        metric: `${checksPassed}/${checksTotal} cleared · ${openFailures.length} critical`,
        lastRun: lastByAgent("Devil's Advocate"),
      },
      correctionCycleActive,
      openFailures,
      openWarnings,
      checksPassed,
      checksTotal,
    };
  }, [focusEvent, items]);

  return (
    <div className="animate-panel space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#DCD9D0] pb-5">
        <div>
          <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.08] font-normal text-[#242722]">
            Agent War Room
          </h1>
          <p className="text-xs text-[#62665E] mt-1">
            Coordinated planning, execution, and audit cycle · Derived from local workspace records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by event"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="h-9 px-3 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722]"
          >
            <option value="all">All Events (Log)</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by agent"
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="h-9 px-3 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722]"
          >
            <option value="all">All Agents</option>
            <option value="Mastermind">Mastermind</option>
            <option value="Workhorse">Workhorse</option>
            <option value="Devil's Advocate">Devil&apos;s Advocate</option>
          </select>

          <Button size="sm" variant="secondary" onClick={loadWarRoom} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </header>

      {error && (
        <div className="border border-[#D76543] bg-[#F7E8E3] rounded-[8px] p-4 text-sm text-[#242722]">
          {error}
        </div>
      )}

      {/* Three Agent Control Cards + Visual Workflow Pipeline */}
      {focusEvent && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#53574F]">
              Active Event Context:{" "}
              <button
                type="button"
                onClick={() => onOpenEventWorkspace(focusEvent.summary.id)}
                className="font-medium text-[#242722] underline decoration-[#C9C5BA] underline-offset-2 hover:decoration-[#D76543] cursor-pointer"
              >
                {focusEvent.summary.name}
              </button>
            </div>
            <span className="font-mono-num text-[11px] text-[#62665E]">
              {agentStats.correctionCycleActive
                ? "Correction cycle active"
                : "Pipeline nominal"}
            </span>
          </div>

          {/* 3 Agent Cards with Flow Arrows */}
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-3 items-stretch">
            {/* 1. Mastermind */}
            <div className="lg:col-span-3 surface-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#242722]">
                    <Compass className="w-4 h-4 text-[#242722]" />
                    Mastermind
                  </span>
                  <Badge tone={agentStats.mastermind.tone}>
                    {agentStats.mastermind.status}
                  </Badge>
                </div>
                <p className="text-xs text-[#62665E]">Strategic Planner</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono-num text-[11px]">
                  <span className="text-[#53574F]">Plan Coverage</span>
                  <span className="text-[#242722] font-medium">
                    {agentStats.mastermind.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#242722] rounded-full transition-all duration-500"
                    style={{ width: `${agentStats.mastermind.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#62665E] pt-1">
                  <span>{agentStats.mastermind.metric}</span>
                  {agentStats.mastermind.lastRun && (
                    <span className="font-mono-num">
                      {formatRelativeTimestamp(agentStats.mastermind.lastRun)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Connector 1 -> 2 */}
            <div className="hidden lg:flex lg:col-span-1 flex-col items-center justify-center text-[#787C73] gap-1">
              <span className="font-mono-num text-[9px] uppercase tracking-wider">
                Brief
              </span>
              <ArrowRight className="w-4 h-4 text-[#242722]" />
            </div>

            {/* 2. Workhorse */}
            <div className="lg:col-span-3 surface-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#242722]">
                    <Wrench className="w-4 h-4 text-[#565E4A]" />
                    Workhorse
                  </span>
                  <Badge tone={agentStats.workhorse.tone}>
                    {agentStats.workhorse.status}
                  </Badge>
                </div>
                <p className="text-xs text-[#62665E]">Execution Specialist</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono-num text-[11px]">
                  <span className="text-[#53574F]">Task Completion</span>
                  <span className="text-[#242722] font-medium">
                    {agentStats.workhorse.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#78816A] rounded-full transition-all duration-500"
                    style={{ width: `${agentStats.workhorse.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#62665E] pt-1">
                  <span>{agentStats.workhorse.metric}</span>
                  {agentStats.workhorse.lastRun && (
                    <span className="font-mono-num">
                      {formatRelativeTimestamp(agentStats.workhorse.lastRun)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Connector 2 -> 3 */}
            <div className="hidden lg:flex lg:col-span-1 flex-col items-center justify-center text-[#787C73] gap-1">
              <span className="font-mono-num text-[9px] uppercase tracking-wider">
                Verify
              </span>
              <ArrowRight className="w-4 h-4 text-[#242722]" />
            </div>

            {/* 3. Devil's Advocate */}
            <div className="lg:col-span-3 surface-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#242722]">
                    <ShieldAlert className="w-4 h-4 text-[#D76543]" />
                    Devil&apos;s Advocate
                  </span>
                  <Badge tone={agentStats.advocate.tone}>
                    {agentStats.advocate.status}
                  </Badge>
                </div>
                <p className="text-xs text-[#62665E]">Independent Auditor</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono-num text-[11px]">
                  <span className="text-[#53574F]">Audit Pass Rate</span>
                  <span className="text-[#242722] font-medium">
                    {agentStats.advocate.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      agentStats.correctionCycleActive
                        ? "bg-[#D76543]"
                        : "bg-[#78816A]"
                    }`}
                    style={{ width: `${agentStats.advocate.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#62665E] pt-1">
                  <span>{agentStats.advocate.metric}</span>
                  {agentStats.advocate.lastRun && (
                    <span className="font-mono-num">
                      {formatRelativeTimestamp(agentStats.advocate.lastRun)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Visual Correction Cycle Feedback Loop (Desktop Pipeline Arc) */}
          <div className="hidden lg:block px-2 -mt-1">
            <svg
              viewBox="0 0 1100 54"
              className="w-full h-[54px] overflow-visible"
              aria-label={
                agentStats.correctionCycleActive
                  ? "Active correction cycle from Devil's Advocate to Workhorse and Mastermind"
                  : "Verified pipeline with no active correction cycle"
              }
            >
              {/* Return line from Devil's Advocate (center ~950) back to Workhorse (center ~550) & Mastermind (center ~150) */}
              <path
                d="M 950 4 L 950 28 Q 950 38 938 38 L 162 38 Q 150 38 150 28 L 150 8"
                fill="none"
                stroke={agentStats.correctionCycleActive ? "#D76543" : "#78816A"}
                strokeWidth={agentStats.correctionCycleActive ? "2" : "1.5"}
                strokeDasharray={agentStats.correctionCycleActive ? "none" : "5 5"}
              />
              {/* Branch return arrow up into Workhorse */}
              <path
                d="M 550 38 L 550 8"
                fill="none"
                stroke={agentStats.correctionCycleActive ? "#D76543" : "#78816A"}
                strokeWidth={agentStats.correctionCycleActive ? "2" : "1.5"}
                strokeDasharray={agentStats.correctionCycleActive ? "none" : "5 5"}
              />
              {/* Arrowheads pointing up into Mastermind & Workhorse */}
              <polygon
                points="150,4 144,13 156,13"
                fill={agentStats.correctionCycleActive ? "#D76543" : "#78816A"}
              />
              <polygon
                points="550,4 544,13 556,13"
                fill={agentStats.correctionCycleActive ? "#D76543" : "#78816A"}
              />
              {/* Starting node dot at Devil's Advocate */}
              <circle
                cx="950"
                cy="4"
                r="3.5"
                fill={agentStats.correctionCycleActive ? "#D76543" : "#78816A"}
              />
              {/* Centered pill label along the return path */}
              <rect
                x="395"
                y="26"
                width="310"
                height="22"
                rx="6"
                fill={agentStats.correctionCycleActive ? "#F7E8E3" : "#E9ECE4"}
                stroke={agentStats.correctionCycleActive ? "#D76543" : "#C9D1BE"}
                strokeWidth="1"
              />
              <text
                x="550"
                y="40.5"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={agentStats.correctionCycleActive ? "#B5492B" : "#4A523F"}
              >
                {agentStats.correctionCycleActive
                  ? `Correction Loop: ${agentStats.openFailures.length} Critical ${
                      agentStats.openFailures.length === 1 ? "Fix" : "Fixes"
                    } Returned`
                  : "Verified — No Correction Required"}
              </text>
            </svg>
          </div>

          {/* Correction Cycle & Audit Summary Strip */}
          <div
            className={`rounded-[9px] border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
              agentStats.correctionCycleActive
                ? "border-[#D76543] bg-[#F7E8E3]/70"
                : "border-[#C9D1BE] bg-[#E9ECE4]/65"
            }`}
          >
            <div className="flex items-start gap-3">
              {agentStats.correctionCycleActive ? (
                <RotateCcw className="w-4 h-4 text-[#D76543] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#565E4A] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#242722]">
                  {agentStats.correctionCycleActive
                    ? `Correction Cycle Active — Devil's Advocate returned ${agentStats.openFailures.length} critical ${
                        agentStats.openFailures.length === 1 ? "issue" : "issues"
                      } to Workhorse`
                    : "Correction Cycle Clear — All critical audit rules passed"}
                </div>
                {agentStats.openFailures.length > 0 ? (
                  <ul className="text-xs text-[#4D5149] space-y-0.5">
                    {agentStats.openFailures.map((f) => (
                      <li key={f.id}>
                        • {f.title} {f.suggested_correction ? `→ ${f.suggested_correction}` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#4D5149]">
                    {agentStats.checksPassed} of {agentStats.checksTotal} checks cleared
                    {agentStats.openWarnings.length > 0
                      ? ` · ${agentStats.openWarnings.length} minor warning(s) under observation`
                      : "."}
                  </p>
                )}
              </div>
            </div>

            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpenEventWorkspace(focusEvent.summary.id)}
              className="shrink-0 self-start lg:self-center"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Open Event Workspace
            </Button>
          </div>
        </section>
      )}

      {/* Compact Audit Findings + Execution History Log */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Audit Results Snapshot */}
        {focusEvent && (
          <div className="xl:col-span-4 surface-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#DCD9D0] pb-2.5">
              <h2 className="font-editorial text-xl font-medium text-[#242722]">
                Latest Audit Results
              </h2>
              <span className="font-mono-num text-[11px] text-[#62665E]">
                {focusEvent.checks.length} checks
              </span>
            </div>

            {focusEvent.checks.length === 0 ? (
              <p className="text-xs text-[#62665E] py-3">
                No audit checks recorded for this event yet.
              </p>
            ) : (
              <div className="divide-y divide-[#DCD9D0]">
                {focusEvent.checks.map((chk) => {
                  const passed = chk.status === "passed" || chk.acknowledged;
                  return (
                    <div key={chk.id} className="py-2.5 flex items-start gap-2.5">
                      {passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#565E4A] shrink-0 mt-0.5" />
                      ) : chk.status === "failed" ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#D76543] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-[#A97126] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#242722]">
                          {chk.title}
                        </p>
                        <p className="text-[11px] text-[#62665E] mt-0.5">
                          {chk.risk_category || "Operations"} ·{" "}
                          {passed ? "Cleared" : chk.status === "failed" ? "Failed" : "Warning"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Execution History & Activity Log */}
        <div className={focusEvent ? "xl:col-span-8 space-y-3" : "xl:col-span-12 space-y-3"}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCD9D0] pb-2.5">
            <div className="flex items-center gap-2.5">
              <h2 className="font-editorial text-xl font-medium text-[#242722]">
                Execution History
              </h2>
              <span className="font-mono-num text-[11px] text-[#62665E]">
                {filteredItems.length}
                {searchQuery ? ` of ${items.length}` : ""}{" "}
                {filteredItems.length === 1 ? "entry" : "entries"}
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#787C73] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search execution log..."
                aria-label="Search execution history"
                className="h-8 pl-8 pr-7 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] placeholder:text-[#787C73] w-full sm:w-56 focus:outline-none focus:border-[#242722]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear log search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#787C73] hover:text-[#242722] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <div className="h-20 rounded-[8px] skeleton-shimmer" />
              <div className="h-20 rounded-[8px] skeleton-shimmer" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="No activity recorded"
              description="Generate a plan, run risk checks, or simulate a scenario to record execution history."
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              title="No matching log entries"
              description="Clear or adjust your search keyword to view all recorded activity."
              action={
                <Button size="sm" onClick={() => setSearchQuery("")}>
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="surface-card divide-y divide-[#DCD9D0] overflow-hidden">
              {filteredItems.map((entry) => {
                const eventLabel =
                  entry.event_name || eventNames.get(entry.event_id) || "Event";

                return (
                  <div
                    key={entry.id}
                    className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 hover:bg-[#ECE9E0]/30 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={agentTone[entry.agent_name] ?? "neutral"}>
                          {entry.agent_name}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => onOpenEventWorkspace(entry.event_id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#242722] underline decoration-[#C9C5BA] underline-offset-2 hover:decoration-[#D76543] cursor-pointer"
                        >
                          {eventLabel}
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>

                      <p className="text-[13px] font-medium text-[#242722]">
                        {entry.action_summary}
                      </p>
                      {entry.detail && (
                        <p className="text-xs text-[#4D5149]">{entry.detail}</p>
                      )}
                    </div>

                    <div
                      title={entry.created_at.slice(0, 10)}
                      className="font-mono-num text-[11px] text-[#62665E] shrink-0"
                    >
                      {formatRelativeTimestamp(entry.created_at)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
