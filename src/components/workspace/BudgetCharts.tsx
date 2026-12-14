import { useMemo, useState } from "react";
import type { BudgetItem } from "../../types/operations";
import { formatINR } from "../../lib/format";

interface BudgetChartsProps {
  items: BudgetItem[];
  allocatedBudget: number;
}

const SLICE_PALETTE = [
  "#242722",
  "#D76543",
  "#78816A",
  "#A97126",
  "#586974",
  "#8D6A58",
  "#4A5942",
];

function compactINR(value: number): string {
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)}L`;
  }
  if (value >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${value}`;
}

export function BudgetCharts({ items, allocatedBudget }: BudgetChartsProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const activeIdx = hoveredIdx ?? selectedIdx;

  // Group budget lines by category for clean aggregation
  const categories = useMemo(() => {
    const map = new Map<string, { category: string; planned: number; actual: number }>();
    for (const item of items) {
      const existing = map.get(item.category);
      if (existing) {
        existing.planned += item.planned_amount;
        existing.actual += item.actual_amount;
      } else {
        map.set(item.category, {
          category: item.category,
          planned: item.planned_amount,
          actual: item.actual_amount,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Math.max(b.planned, b.actual) - Math.max(a.planned, a.actual)
    );
  }, [items]);

  const totalBasis = useMemo(
    () => categories.reduce((sum, c) => sum + (c.actual > 0 ? c.actual : c.planned), 0),
    [categories]
  );

  // Build SVG donut arc segments
  const donutSegments = useMemo(() => {
    if (totalBasis <= 0) return [];
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return categories.map((cat, idx) => {
      const value = cat.actual > 0 ? cat.actual : cat.planned;
      const pct = (value / totalBasis) * 100;
      const arcLength = (value / totalBasis) * circumference;
      const dashOffset = -cumulative;
      cumulative += arcLength;
      return {
        ...cat,
        value,
        pct,
        color: SLICE_PALETTE[idx % SLICE_PALETTE.length],
        dashArray: `${Math.max(arcLength - 2, 1)} ${circumference}`,
        dashOffset,
      };
    });
  }, [categories, totalBasis]);

  if (categories.length === 0) {
    return null;
  }

  const focusedSlice =
    activeIdx !== null ? donutSegments[activeIdx] ?? null : null;
  const focusedCategory =
    activeIdx !== null ? categories[activeIdx] ?? null : null;

  const maxBarValue = Math.max(
    1,
    ...categories.map((c) => Math.max(c.planned, c.actual))
  );
  // Nice rounded upper bound for Y-axis
  const yAxisMax = Math.ceil(maxBarValue / 10000) * 10000 || maxBarValue;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(yAxisMax * t));

  const overspentCount = categories.filter((c) => c.actual > c.planned).length;

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* 5. Budget Distribution Donut Chart */}
      <div className="xl:col-span-5 surface-card p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-2 border-b border-[#DCD9D0] pb-3">
          <div>
            <h2 className="font-editorial text-[20px] font-medium text-[#242722]">
              Budget Distribution
            </h2>
            <p className="text-xs text-[#62665E] mt-0.5">
              Category share by recorded spend
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedIdx !== null && (
              <button
                type="button"
                onClick={() => setSelectedIdx(null)}
                className="font-mono-num text-[11px] text-[#242722] underline decoration-[#C9C5BA] underline-offset-2 hover:decoration-[#D76543] cursor-pointer"
              >
                Clear
              </button>
            )}
            <span className="font-mono-num text-[11px] text-[#62665E]">
              {categories.length} {categories.length === 1 ? "category" : "categories"}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative w-44 h-44 shrink-0">
            <svg
              viewBox="0 0 160 160"
              className="w-full h-full -rotate-90"
              role="img"
              aria-label="Budget distribution donut chart"
            >
              <circle
                cx="80"
                cy="80"
                r="64"
                fill="none"
                stroke="#ECE9E0"
                strokeWidth="18"
              />
              {donutSegments.map((seg, idx) => {
                const isActive = activeIdx === idx;
                const isDimmed = activeIdx !== null && !isActive;
                return (
                  <circle
                    key={seg.category}
                    cx="80"
                    cy="80"
                    r="64"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? 22 : 18}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    opacity={isDimmed ? 0.35 : 1}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() =>
                      setSelectedIdx((prev) => (prev === idx ? null : idx))
                    }
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
              <span className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-[#62665E] truncate max-w-[100px]">
                {focusedSlice ? focusedSlice.category : "Total"}
              </span>
              <span className="font-mono-num text-[16px] font-semibold text-[#242722] mt-0.5">
                {formatINR(focusedSlice ? focusedSlice.value : totalBasis)}
              </span>
              <span className="font-mono-num text-[11px] text-[#53574F]">
                {focusedSlice
                  ? `${focusedSlice.pct.toFixed(1)}%`
                  : `${Math.round((totalBasis / Math.max(allocatedBudget, 1)) * 100)}% of cap`}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-1.5">
            {donutSegments.map((seg, idx) => {
              const isActive = activeIdx === idx;
              return (
                <button
                  key={seg.category}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() =>
                    setSelectedIdx((prev) => (prev === idx ? null : idx))
                  }
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] text-left transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#ECE9E0] ring-1 ring-[#C9C5BA]"
                      : "hover:bg-[#ECE9E0]/55"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-xs text-[#242722] truncate">
                      {seg.category}
                    </span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#53574F] shrink-0">
                    {seg.pct.toFixed(0)}% · {compactINR(seg.value)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Planned vs Actual Bar Graph */}
      <div className="xl:col-span-7 surface-card p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCD9D0] pb-3">
          <div>
            <h2 className="font-editorial text-[20px] font-medium text-[#242722]">
              Planned vs Actual Spend
            </h2>
            <p className="text-xs text-[#62665E] mt-0.5">
              {overspentCount > 0
                ? `${overspentCount} ${overspentCount === 1 ? "category exceeds" : "categories exceed"} planned budget`
                : "All categories tracking within planned amounts"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#53574F]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#C9C5BA]" />
              Planned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#78816A]" />
              Actual (On Track)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D76543]" />
              Overspent
            </span>
          </div>
        </div>

        {/* Interactive Readout Bar (Synced with Donut & Bar Chart) */}
        <div className="min-h-[28px] flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F4F2EC] border border-[#DCD9D0] rounded-[6px] px-3 py-1.5">
          {focusedCategory ? (
            <>
              <span className="font-medium text-[#242722] truncate">
                {focusedCategory.category}
              </span>
              <span className="font-mono-num text-[11px] text-[#4D5149] flex flex-wrap items-center gap-3">
                <span>Planned: {formatINR(focusedCategory.planned)}</span>
                <span>Actual: {formatINR(focusedCategory.actual)}</span>
                {focusedCategory.actual > focusedCategory.planned ? (
                  <span className="text-[#B5492B] font-medium">
                    +{formatINR(focusedCategory.actual - focusedCategory.planned)} over
                  </span>
                ) : (
                  <span className="text-[#565E4A] font-medium">
                    {formatINR(focusedCategory.planned - focusedCategory.actual)} under
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="text-[#62665E]">
              Hover or click any category in either chart to inspect exact variance.
            </span>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${Math.max(460, categories.length * 108 + 64)} 220`}
            className="w-full h-56 min-w-[420px]"
            role="img"
            aria-label="Planned versus actual spend bar graph"
          >
            {/* Horizontal grid lines */}
            {yTicks.map((tick) => {
              const y = 176 - (tick / yAxisMax) * 148;
              return (
                <g key={tick}>
                  <line
                    x1={52}
                    y1={y}
                    x2={Math.max(448, categories.length * 108 + 52)}
                    y2={y}
                    stroke="#DCD9D0"
                    strokeDasharray={tick === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={46}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-[#62665E] font-mono-num text-[10px]"
                  >
                    {compactINR(tick)}
                  </text>
                </g>
              );
            })}

            {/* Category Bar Groups */}
            {categories.map((cat, idx) => {
              const groupWidth =
                (Math.max(448, categories.length * 108 + 52) - 56) /
                categories.length;
              const centerX = 56 + idx * groupWidth + groupWidth / 2;
              const barW = Math.min(26, Math.max(16, groupWidth * 0.24));
              const gap = 5;

              const plannedH = Math.max(2, (cat.planned / yAxisMax) * 148);
              const actualH = Math.max(2, (cat.actual / yAxisMax) * 148);
              const isOver = cat.actual > cat.planned;
              const isHighlighted = activeIdx === idx;
              const isDimmed = activeIdx !== null && !isHighlighted;
              const shortName =
                cat.category.length > 15
                  ? `${cat.category.slice(0, 14)}…`
                  : cat.category;

              return (
                <g
                  key={cat.category}
                  className="cursor-pointer transition-opacity duration-150"
                  opacity={isDimmed ? 0.45 : 1}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() =>
                    setSelectedIdx((prev) => (prev === idx ? null : idx))
                  }
                >
                  {isHighlighted && (
                    <rect
                      x={centerX - barW - gap - 6}
                      y={22}
                      width={barW * 2 + gap * 2 + 12}
                      height={156}
                      rx={6}
                      fill="#ECE9E0"
                      opacity={0.7}
                    />
                  )}

                  {/* Planned bar */}
                  <rect
                    x={centerX - barW - gap / 2}
                    y={176 - plannedH}
                    width={barW}
                    height={plannedH}
                    rx={3}
                    fill="#C9C5BA"
                  />

                  {/* Actual bar */}
                  <rect
                    x={centerX + gap / 2}
                    y={176 - actualH}
                    width={barW}
                    height={actualH}
                    rx={3}
                    fill={isOver ? "#D76543" : "#78816A"}
                  />

                  {/* Overspend marker */}
                  {isOver && (
                    <text
                      x={centerX + gap / 2 + barW / 2}
                      y={Math.max(16, 170 - actualH)}
                      textAnchor="middle"
                      className="fill-[#B5492B] font-mono-num text-[9.5px] font-semibold"
                    >
                      +{compactINR(cat.actual - cat.planned)}
                    </text>
                  )}

                  {/* X-axis label */}
                  <text
                    x={centerX}
                    y={196}
                    textAnchor="middle"
                    className={`text-[10.5px] ${
                      isHighlighted ? "fill-[#242722] font-medium" : "fill-[#53574F]"
                    }`}
                  >
                    {shortName}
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
