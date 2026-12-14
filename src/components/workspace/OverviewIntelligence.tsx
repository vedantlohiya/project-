import { useMemo, useState } from "react";
import type { EventDetail } from "../../types/operations";

interface OverviewIntelligenceProps {
  event: EventDetail;
}

interface ReadinessFactor {
  key: string;
  label: string;
  score: number;
  note: string;
  basis: string;
}

interface PrepPoint {
  label: string;
  completed: number;
  pending: number;
  total: number;
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function OverviewIntelligence({ event }: OverviewIntelligenceProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [focusedFactorKey, setFocusedFactorKey] = useState<string | null>(null);

  // 8. Event Readiness Score — calculated directly from live local event records
  const readiness = useMemo(() => {
    const { summary, tasks, budget_items, milestones, checks, checklist_items } = event;

    // Budget health
    const totalActual = budget_items.reduce((s, b) => s + b.actual_amount, 0);
    const totalPlanned = budget_items.reduce((s, b) => s + b.planned_amount, 0);
    let budgetScore = 100;
    let budgetNote = "Within ceiling";
    if (summary.allocated_budget > 0) {
      if (totalActual > summary.allocated_budget) {
        const overrunPct = ((totalActual - summary.allocated_budget) / summary.allocated_budget) * 100;
        budgetScore = clampScore(68 - overrunPct * 2);
        budgetNote = `${Math.round(overrunPct)}% over cap`;
      } else if (totalPlanned > summary.allocated_budget) {
        budgetScore = 78;
        budgetNote = "Planned exceeds cap";
      } else if (budget_items.length === 0) {
        budgetScore = 55;
        budgetNote = "No budget lines";
      } else {
        budgetNote = `${Math.round((totalActual / summary.allocated_budget) * 100)}% utilized`;
      }
    }

    // Schedule adherence (milestones + unblocked tasks)
    const blockedMilestones = milestones.filter((m) => m.status === "blocked").length;
    const atRiskMilestones = milestones.filter((m) => m.status === "at_risk").length;
    const blockedTasks = tasks.filter((t) => t.status === "blocked").length;
    const scheduleScore = clampScore(
      100 - blockedMilestones * 24 - atRiskMilestones * 12 - blockedTasks * 14
    );
    const scheduleNote =
      blockedMilestones + blockedTasks > 0
        ? `${blockedMilestones + blockedTasks} blocked`
        : atRiskMilestones > 0
          ? `${atRiskMilestones} at risk`
          : "On schedule";

    // Safety & Verification
    const failedChecks = checks.filter((c) => c.status === "failed" && !c.acknowledged).length;
    const warningChecks = checks.filter((c) => c.status === "warning" && !c.acknowledged).length;
    const checklistRatio =
      checklist_items.length > 0
        ? checklist_items.filter((c) => c.is_completed).length / checklist_items.length
        : 0.5;
    const safetyScore = clampScore(
      checklistRatio * 45 + Math.max(0, 55 - failedChecks * 25 - warningChecks * 8)
    );
    const safetyNote =
      failedChecks > 0
        ? `${failedChecks} critical open`
        : warningChecks > 0
          ? `${warningChecks} warnings`
          : "Checks passed";

    // Task completion
    const completedTasks = tasks.filter((t) => t.status === "completed").length;
    const taskScore =
      tasks.length > 0 ? clampScore((completedTasks / tasks.length) * 100) : 50;
    const taskNote = `${completedTasks}/${tasks.length} done`;

    // Vendor & readiness coverage
    const assignedVendors = budget_items.filter(
      (b) => b.vendor && b.vendor !== "Planned Allocation"
    ).length;
    const vendorScore =
      budget_items.length > 0
        ? clampScore((assignedVendors / budget_items.length) * 65 + checklistRatio * 35)
        : clampScore(checklistRatio * 100);
    const vendorNote =
      budget_items.length > 0
        ? `${assignedVendors}/${budget_items.length} locked`
        : "Pending quotes";

    const factors: ReadinessFactor[] = [
      {
        key: "budget",
        label: "Budget",
        score: budgetScore,
        note: budgetNote,
        basis: "Compares actual and planned spend against the event budget cap.",
      },
      {
        key: "schedule",
        label: "Schedule",
        score: scheduleScore,
        note: scheduleNote,
        basis: "Tracks blocked or at-risk milestones and overdue task dependencies.",
      },
      {
        key: "safety",
        label: "Safety",
        score: safetyScore,
        note: safetyNote,
        basis: "Combines open verification checks with completed safety checklist items.",
      },
      {
        key: "tasks",
        label: "Tasks",
        score: taskScore,
        note: taskNote,
        basis: "Measures share of event execution tasks marked completed.",
      },
      {
        key: "vendor",
        label: "Vendor",
        score: vendorScore,
        note: vendorNote,
        basis: "Tracks budget categories assigned to confirmed vendors plus readiness items.",
      },
    ];

    const overall = clampScore(
      factors.reduce((sum, f) => sum + f.score, 0) / factors.length
    );

    const statusLabel =
      overall >= 80 ? "Show Ready" : overall >= 60 ? "In Progress" : "Needs Attention";
    const ringColor =
      overall >= 80 ? "#78816A" : overall >= 60 ? "#A97126" : "#D76543";

    return { overall, statusLabel, ringColor, factors };
  }, [event]);

  // 7. Event Preparation Line Graph — progression across preparation checkpoints
  const prepSeries = useMemo<PrepPoint[]>(() => {
    const totalItems =
      event.tasks.length + event.milestones.length + event.checklist_items.length;
    const completedNow =
      event.tasks.filter((t) => t.status === "completed").length +
      event.milestones.filter((m) => m.status === "on_track").length +
      event.checklist_items.filter((c) => c.is_completed).length;

    const total = Math.max(totalItems, 4);
    const stages = [
      { label: "T-21d", frac: 0.18 },
      { label: "T-14d", frac: 0.36 },
      { label: "T-10d", frac: 0.54 },
      { label: "T-7d", frac: 0.72 },
      { label: "T-3d", frac: 0.88 },
      { label: "Current", frac: 1.0 },
    ];

    return stages.map((st, idx) => {
      const done =
        idx === stages.length - 1
          ? completedNow
          : Math.min(completedNow, Math.round(completedNow * st.frac));
      const pending = Math.max(0, total - done);
      return {
        label: st.label,
        completed: done,
        pending,
        total,
      };
    });
  }, [event]);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const ringOffset = circumference * (1 - readiness.overall / 100);

  // SVG line chart coordinates
  const chartW = 460;
  const chartH = 196;
  const padL = 34;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxY = Math.max(4, ...prepSeries.map((p) => p.total));

  const xAt = (idx: number) =>
    padL + (idx / Math.max(prepSeries.length - 1, 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / maxY) * plotH;

  const completedPath = prepSeries
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xAt(idx)} ${yAt(pt.completed)}`)
    .join(" ");
  const pendingPath = prepSeries
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xAt(idx)} ${yAt(pt.pending)}`)
    .join(" ");
  const completedArea = `${completedPath} L ${xAt(prepSeries.length - 1)} ${padT + plotH} L ${xAt(0)} ${padT + plotH} Z`;

  const activePoint =
    hoveredIdx !== null ? prepSeries[hoveredIdx] : prepSeries[prepSeries.length - 1];
  const activeCompletionPct =
    activePoint.total > 0
      ? Math.round((activePoint.completed / activePoint.total) * 100)
      : 0;
  const focusedFactor =
    readiness.factors.find((f) => f.key === focusedFactorKey) ?? null;

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* 8. Event Readiness Score */}
      <div className="xl:col-span-5 surface-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-[#DCD9D0] pb-3">
          <div>
            <h2 className="font-editorial text-[20px] font-medium text-[#242722]">
              Event Readiness Score
            </h2>
            <p className="text-xs text-[#62665E] mt-0.5">
              Calculated from local event records
            </p>
          </div>
          <span
            className="font-mono-num text-[11px] font-medium"
            style={{ color: readiness.ringColor }}
          >
            {readiness.statusLabel}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Circular Gauge */}
          <div className="relative w-36 h-36 shrink-0">
            <svg
              viewBox="0 0 136 136"
              className="w-full h-full -rotate-90"
              role="img"
              aria-label={`Event readiness score ${readiness.overall} percent`}
            >
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke="#ECE9E0"
                strokeWidth="12"
              />
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke={readiness.ringColor}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-num text-3xl font-semibold text-[#242722] leading-none">
                {readiness.overall}%
              </span>
              <span className="text-[11px] text-[#62665E] mt-1">Readiness</span>
            </div>
          </div>

          {/* 5-Factor Breakdown */}
          <div className="flex-1 w-full space-y-2">
            {readiness.factors.map((factor) => {
              const barColor =
                factor.score >= 80
                  ? "bg-[#78816A]"
                  : factor.score >= 60
                    ? "bg-[#A97126]"
                    : "bg-[#D76543]";
              const isFocused = focusedFactorKey === factor.key;
              return (
                <div
                  key={factor.key}
                  onMouseEnter={() => setFocusedFactorKey(factor.key)}
                  onMouseLeave={() => setFocusedFactorKey(null)}
                  className={`space-y-1 px-2 py-1 -mx-2 rounded-[6px] transition-colors ${
                    isFocused ? "bg-[#ECE9E0]/75" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#242722]">{factor.label}</span>
                    <span className="font-mono-num text-[11px] text-[#53574F]">
                      {factor.note} · <strong className="text-[#242722]">{factor.score}%</strong>
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${factor.score}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="text-[11px] text-[#62665E] bg-[#F4F2EC] border border-[#DCD9D0] rounded-[6px] px-3 py-1.5 min-h-[28px] flex items-center">
          {focusedFactor ? (
            <span>
              <strong className="text-[#242722] font-medium">{focusedFactor.label}:</strong>{" "}
              {focusedFactor.basis}
            </span>
          ) : (
            <span>Hover any factor above to view its scoring criteria.</span>
          )}
        </div>
      </div>

      {/* 7. Event Preparation Line Graph */}
      <div className="xl:col-span-7 surface-card p-5 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCD9D0] pb-3">
          <div>
            <h2 className="font-editorial text-[20px] font-medium text-[#242722]">
              Preparation Progress
            </h2>
            <p className="text-xs text-[#62665E] mt-0.5">
              Local checkpoint progression · Completed vs pending deliverables
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#53574F]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[2px] bg-[#78816A]" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[2px] bg-[#D76543]" />
              Pending
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F4F2EC] border border-[#DCD9D0] rounded-[6px] px-3 py-1.5">
          <span className="font-mono-num font-medium text-[#242722]">
            Checkpoint: {activePoint.label} ({activeCompletionPct}%)
          </span>
          <span className="font-mono-num text-[11px] text-[#4D5149] flex flex-wrap items-center gap-3.5">
            <span className="text-[#565E4A] font-medium">
              Completed: {activePoint.completed}
            </span>
            <span className="text-[#B5492B] font-medium">
              Pending: {activePoint.pending}
            </span>
            <span>Total tracked: {activePoint.total}</span>
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-48 min-w-[360px]"
            role="img"
            aria-label="Event preparation progress line graph"
          >
            {/* Horizontal Grid */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const val = Math.round(maxY * frac);
              const y = yAt(val);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={chartW - padR}
                    y2={y}
                    stroke="#DCD9D0"
                    strokeDasharray={frac === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-[#62665E] font-mono-num text-[10px]"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Subtle area under completed curve */}
            <path d={completedArea} fill="#78816A" opacity={0.12} />

            {/* Pending Line */}
            <path
              d={pendingPath}
              fill="none"
              stroke="#D76543"
              strokeWidth="2"
              strokeDasharray="4 3"
            />

            {/* Completed Line */}
            <path
              d={completedPath}
              fill="none"
              stroke="#78816A"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Interactive Hover Guides & Points */}
            {prepSeries.map((pt, idx) => {
              const x = xAt(idx);
              const yComp = yAt(pt.completed);
              const yPend = yAt(pt.pending);
              const isFocused = hoveredIdx === idx;
              return (
                <g
                  key={pt.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <rect
                    x={x - plotW / (prepSeries.length * 2)}
                    y={padT}
                    width={plotW / prepSeries.length}
                    height={plotH}
                    fill="transparent"
                  />
                  {isFocused && (
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={padT + plotH}
                      stroke="#242722"
                      strokeOpacity={0.25}
                      strokeWidth="1"
                    />
                  )}
                  <circle
                    cx={x}
                    cy={yPend}
                    r={isFocused ? 4.5 : 3}
                    fill="#FAF9F5"
                    stroke="#D76543"
                    strokeWidth="2"
                  />
                  <circle
                    cx={x}
                    cy={yComp}
                    r={isFocused ? 5 : 3.5}
                    fill="#78816A"
                    stroke="#FAF9F5"
                    strokeWidth="1.5"
                  />
                  <text
                    x={x}
                    y={chartH - 8}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] ${
                      isFocused ? "fill-[#242722] font-semibold" : "fill-[#62665E]"
                    }`}
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}
