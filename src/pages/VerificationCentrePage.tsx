import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CloudRain,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import type {
  AttentionItem,
  EventSummary,
  SystemStatus,
  WeatherContingency,
} from "../types/operations";
import {
  fetchAllVerificationChecks,
  fetchEventDetail,
  runEventVerification,
  toggleAcknowledgeCheck,
  toggleWeatherAction,
} from "../lib/api";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";

interface VerificationCentrePageProps {
  events: EventSummary[];
  system: SystemStatus;
  onVerificationChanged: () => void;
  onOpenEventWorkspace: (eventId: number) => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

type RiskLevel = "high" | "medium" | "low";
type StatusFilter = "all" | "open" | "resolved";

function getRiskCoords(check: AttentionItem): { impact: number; probability: number } {
  const impact = Math.max(1, Math.min(5, check.impact ?? (check.severity === "critical" ? 5 : check.severity === "warning" ? 3 : 2)));
  const probability = Math.max(1, Math.min(5, check.probability ?? (check.status === "failed" ? 4 : check.status === "warning" ? 3 : 1)));
  return { impact, probability };
}

function getRiskLevel(impact: number, probability: number): RiskLevel {
  const score = impact * probability;
  if (score >= 15) return "high";
  if (score >= 6) return "medium";
  return "low";
}

function isCheckResolved(check: AttentionItem): boolean {
  return check.status === "passed" || check.acknowledged;
}

const IMPACT_LABELS: Record<number, string> = {
  5: "Severe",
  4: "Major",
  3: "Moderate",
  2: "Minor",
  1: "Negligible",
};

const PROBABILITY_LABELS: Record<number, string> = {
  1: "Rare",
  2: "Unlikely",
  3: "Possible",
  4: "Likely",
  5: "Almost Certain",
};

export function VerificationCentrePage({
  events,
  onVerificationChanged,
  onOpenEventWorkspace,
  onNotify,
}: VerificationCentrePageProps) {
  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 0);
  const [checks, setChecks] = useState<AttentionItem[]>([]);
  const [weather, setWeather] = useState<WeatherContingency | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);

  // Filters
  const [severityFilter, setSeverityFilter] = useState<"all" | RiskLevel>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [matrixCell, setMatrixCell] = useState<{ impact: number; probability: number } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ impact: number; probability: number } | null>(null);

  const activeEvent = events.find((e) => e.id === selectedEventId) ?? events[0];

  async function loadRiskContext(evId: number) {
    if (!evId) {
      setChecks([]);
      setWeather(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [rows, detail] = await Promise.all([
        fetchAllVerificationChecks(evId),
        fetchEventDetail(evId),
      ]);
      setChecks(rows);
      setWeather(detail.weather_contingency);
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to load risk analysis."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMatrixCell(null);
    if (activeEvent) {
      loadRiskContext(activeEvent.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEvent?.id]);

  async function handleRunVerification() {
    if (!activeEvent || running) return;
    setRunning(true);
    try {
      const res = await runEventVerification(activeEvent.id);
      setChecks(res.checks);
      setMatrixCell(null);
      onVerificationChanged();
      onNotify(
        res.failed_count > 0 ? "error" : "success",
        `Risk scan updated: ${res.failed_count} high/failed, ${res.warning_count} warnings, ${res.passed_count} passed.`
      );
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Risk scan failed."
      );
    } finally {
      setRunning(false);
    }
  }

  async function handleToggleAck(checkId: number) {
    setAcknowledgingId(checkId);
    try {
      const updated = await toggleAcknowledgeCheck(checkId);
      setChecks((prev) => prev.map((c) => (c.id === checkId ? updated : c)));
      onVerificationChanged();
      onNotify("info", updated.acknowledged ? "Risk marked resolved." : "Risk reopened.");
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to update risk status."
      );
    } finally {
      setAcknowledgingId(null);
    }
  }

  async function handleToggleWeatherAction(actionId: string) {
    if (!activeEvent) return;
    try {
      const updated = await toggleWeatherAction(activeEvent.id, actionId);
      setWeather(updated);
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to update weather action."
      );
    }
  }

  // Enrich every check with its exact matrix coordinates and computed risk level
  const enrichedRisks = useMemo(() => {
    return checks
      .filter((c) => c.source !== "ai_qualitative")
      .map((check) => {
        const coords = getRiskCoords(check);
        const level = getRiskLevel(coords.impact, coords.probability);
        const resolved = isCheckResolved(check);
        return {
          ...check,
          impact: coords.impact,
          probability: coords.probability,
          score: coords.impact * coords.probability,
          level,
          resolved,
        };
      })
      .sort((a, b) => {
        if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
        return b.score - a.score;
      });
  }, [checks]);

  // 10. Risk Summary counts (without duplicating the matrix grid)
  const summary = useMemo(() => {
    return {
      high: enrichedRisks.filter((r) => r.level === "high").length,
      medium: enrichedRisks.filter((r) => r.level === "medium").length,
      low: enrichedRisks.filter((r) => r.level === "low").length,
      open: enrichedRisks.filter((r) => !r.resolved).length,
      resolved: enrichedRisks.filter((r) => r.resolved).length,
    };
  }, [enrichedRisks]);

  // Matrix lookup map: `${impact}-${probability}` -> items
  const matrixMap = useMemo(() => {
    const map = new Map<string, typeof enrichedRisks>();
    for (const r of enrichedRisks) {
      const key = `${r.impact}-${r.probability}`;
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
    return map;
  }, [enrichedRisks]);

  // Filtered risk ledger
  const filteredRisks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRisks.filter((r) => {
      if (severityFilter !== "all" && r.level !== severityFilter) return false;
      if (statusFilter === "open" && r.resolved) return false;
      if (statusFilter === "resolved" && !r.resolved) return false;
      if (
        matrixCell &&
        (r.impact !== matrixCell.impact || r.probability !== matrixCell.probability)
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.title} ${r.explanation ?? ""} ${r.suggested_correction ?? ""} ${r.risk_category ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedRisks, severityFilter, statusFilter, matrixCell, searchQuery]);

  const previewCell = hoveredCell ?? matrixCell;
  const previewItems = previewCell
    ? matrixMap.get(`${previewCell.impact}-${previewCell.probability}`) ?? []
    : [];

  return (
    <div className="animate-panel space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#DCD9D0] pb-5">
        <div>
          <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.08] font-normal text-[#242722]">
            Risk Analysis
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select event for risk analysis"
            value={activeEvent?.id ?? ""}
            onChange={(e) => setSelectedEventId(Number(e.target.value))}
            className="h-9 px-3 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722]"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          {activeEvent && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpenEventWorkspace(activeEvent.id)}
            >
              Open Workspace
            </Button>
          )}

          <Button
            variant="accent"
            size="md"
            disabled={!activeEvent || running}
            onClick={handleRunVerification}
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scanning...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Run Risk Check
              </>
            )}
          </Button>
        </div>
      </header>

      {/* 10. Risk Summary Bar */}
      {activeEvent && (
        <section
          aria-label="Risk summary"
          className="surface-card grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#DCD9D0] overflow-hidden"
        >
          <div className="p-4">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              High Risks
            </span>
            <div
              className={`mt-1 font-editorial text-3xl leading-none ${
                summary.high > 0 ? "text-[#D76543]" : "text-[#242722]"
              }`}
            >
              {summary.high}
            </div>
          </div>

          <div className="p-4 border-l border-[#DCD9D0] sm:border-l-0">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Medium Risks
            </span>
            <div className="mt-1 font-editorial text-3xl leading-none text-[#A97126]">
              {summary.medium}
            </div>
          </div>

          <div className="p-4">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Low Risks
            </span>
            <div className="mt-1 font-editorial text-3xl leading-none text-[#565E4A]">
              {summary.low}
            </div>
          </div>

          <div className="p-4 border-l border-[#DCD9D0] sm:border-l-0">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Open
            </span>
            <div className="mt-1 font-editorial text-3xl leading-none text-[#242722]">
              {summary.open}
            </div>
          </div>

          <div className="p-4 col-span-2 sm:col-span-1">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Resolved
            </span>
            <div className="mt-1 font-editorial text-3xl leading-none text-[#565E4A]">
              {summary.resolved}
            </div>
          </div>
        </section>
      )}

      {/* 5x5 Risk Matrix + Weather Contingency Intelligence */}
      {!loading && activeEvent && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Interactive 5x5 Risk Matrix */}
          <div className="xl:col-span-7 surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD9D0] pb-3">
              <div>
                <h2 className="font-editorial text-[22px] font-medium text-[#242722]">
                  5×5 Risk Matrix
                </h2>
                <p className="text-xs text-[#62665E] mt-0.5">
                  Impact vs. Probability · Click any cell to filter risks below
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#53574F]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D76543]" />
                  High (15–25)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#A97126]" />
                  Medium (6–14)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#78816A]" />
                  Low (1–5)
                </span>
              </div>
            </div>

            {/* Interactive Cell Hover / Selection Preview */}
            <div className="min-h-[38px] px-3 py-2 rounded-[7px] bg-[#F4F2EC] border border-[#DCD9D0] flex flex-wrap items-center justify-between gap-2 text-xs">
              {previewCell ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono-num text-[11px] font-medium text-[#242722] shrink-0">
                      Impact {previewCell.impact} ({IMPACT_LABELS[previewCell.impact]}) × Probability{" "}
                      {previewCell.probability} ({PROBABILITY_LABELS[previewCell.probability]})
                    </span>
                    <span className="text-[#C9C5BA]">|</span>
                    {previewItems.length > 0 ? (
                      <span className="text-[#4D5149] truncate">
                        {previewItems.map((item) => item.title).join(" · ")}
                      </span>
                    ) : (
                      <span className="text-[#62665E]">No risks recorded in this cell</span>
                    )}
                  </div>
                  <span className="font-mono-num text-[11px] text-[#53574F] shrink-0">
                    Score {previewCell.impact * previewCell.probability}
                  </span>
                </>
              ) : (
                <span className="text-[#62665E]">
                  Hover over any matrix cell to preview risks, or click a cell to filter the Risk Register.
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[440px]">
                <div className="flex items-stretch gap-2">
                  {/* Vertical Axis Label */}
                  <div className="w-5 flex items-center justify-center shrink-0">
                    <span className="-rotate-90 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#62665E] whitespace-nowrap">
                      Impact (1–5)
                    </span>
                  </div>

                  {/* 5x5 Grid */}
                  <div className="flex-1 space-y-1.5">
                    {[5, 4, 3, 2, 1].map((impact) => (
                      <div
                        key={impact}
                        className="grid grid-cols-[74px_repeat(5,minmax(0,1fr))] gap-1.5 items-center"
                      >
                        <div className="text-right pr-2 leading-tight">
                          <span className="font-mono-num text-[11px] font-medium text-[#242722]">
                            {impact}
                          </span>
                          <span className="block text-[10px] text-[#62665E]">
                            {IMPACT_LABELS[impact]}
                          </span>
                        </div>
                        {[1, 2, 3, 4, 5].map((probability) => {
                          const level = getRiskLevel(impact, probability);
                          const cellItems = matrixMap.get(`${impact}-${probability}`) ?? [];
                          const openCount = cellItems.filter((i) => !i.resolved).length;
                          const isSelected =
                            matrixCell?.impact === impact &&
                            matrixCell?.probability === probability;

                          const cellBg =
                            level === "high"
                              ? cellItems.length > 0
                                ? "bg-[#F3D5CB] border-[#D76543]"
                                : "bg-[#F7E8E3]/65 border-[#E8C9BE]"
                              : level === "medium"
                                ? cellItems.length > 0
                                  ? "bg-[#F2DFC2] border-[#A97126]"
                                  : "bg-[#F6EDE0]/65 border-[#E5D3B8]"
                                : cellItems.length > 0
                                  ? "bg-[#DCE3D3] border-[#78816A]"
                                  : "bg-[#E9ECE4]/65 border-[#D2D8C8]";

                          return (
                            <button
                              key={`${impact}-${probability}`}
                              type="button"
                              onMouseEnter={() => setHoveredCell({ impact, probability })}
                              onMouseLeave={() => setHoveredCell(null)}
                              onFocus={() => setHoveredCell({ impact, probability })}
                              onBlur={() => setHoveredCell(null)}
                              onClick={() =>
                                setMatrixCell((prev) =>
                                  prev &&
                                  prev.impact === impact &&
                                  prev.probability === probability
                                    ? null
                                    : { impact, probability }
                                )
                              }
                              title={`Impact ${impact} (${IMPACT_LABELS[impact]}) × Probability ${probability} (${PROBABILITY_LABELS[probability]}) — Score ${impact * probability}`}
                              className={`h-12 rounded-[6px] border flex flex-col items-center justify-center transition-all cursor-pointer ${cellBg} ${
                                isSelected
                                  ? "ring-2 ring-[#242722] ring-offset-1 ring-offset-[#FAF9F5]"
                                  : "hover:brightness-95"
                              }`}
                            >
                              {cellItems.length > 0 ? (
                                <>
                                  <span
                                    className={`font-mono-num text-sm font-semibold leading-none ${
                                      level === "high"
                                        ? "text-[#B5492B]"
                                        : level === "medium"
                                          ? "text-[#8B5A19]"
                                          : "text-[#4A523F]"
                                    }`}
                                  >
                                    {cellItems.length}
                                  </span>
                                  <span className="font-mono-num text-[9px] text-[#53574F] mt-0.5">
                                    {openCount > 0 ? `${openCount} open` : "cleared"}
                                  </span>
                                </>
                              ) : (
                                <span className="font-mono-num text-[10px] text-[#787C73]/60">
                                  {impact * probability}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))}

                    {/* Horizontal Axis Ticks */}
                    <div className="grid grid-cols-[74px_repeat(5,minmax(0,1fr))] gap-1.5 pt-1">
                      <div />
                      {[1, 2, 3, 4, 5].map((p) => (
                        <div key={p} className="text-center leading-tight">
                          <span className="font-mono-num text-[11px] font-medium text-[#242722]">
                            {p}
                          </span>
                          <span className="block text-[9px] text-[#62665E] truncate">
                            {PROBABILITY_LABELS[p]}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="text-center font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#62665E] pl-[74px]">
                      Probability (1–5)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Weather Contingency Intelligence Panel */}
          {weather && (
            <div className="xl:col-span-5 surface-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#DCD9D0] pb-3">
                <div>
                  <h2 className="font-editorial text-[22px] font-medium text-[#242722]">
                    Weather Contingency
                  </h2>
                  <p className="text-xs text-[#62665E] mt-0.5">
                    Local sample forecast · {weather.is_outdoor ? "Outdoor Venue" : "Indoor Venue"}
                  </p>
                </div>
                <Badge
                  tone={
                    weather.risk_level === "high"
                      ? "burnt"
                      : weather.risk_level === "medium"
                        ? "ochre"
                        : "olive"
                  }
                >
                  {weather.risk_level === "high"
                    ? "High Exposure"
                    : weather.risk_level === "medium"
                      ? "Watch"
                      : "Low Exposure"}
                </Badge>
              </div>

              <p className="text-[13px] text-[#242722]">{weather.forecast_summary}</p>

              {/* Weather Metrics */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-[#F4F2EC] border border-[#DCD9D0] rounded-[7px] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] text-[#62665E]">
                    <Thermometer className="w-3 h-3" />
                    Temp
                  </div>
                  <div className="font-mono-num text-base font-medium text-[#242722] mt-0.5">
                    {weather.temperature_c}°C
                  </div>
                </div>
                <div className="bg-[#F4F2EC] border border-[#DCD9D0] rounded-[7px] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] text-[#62665E]">
                    <CloudRain className="w-3 h-3" />
                    Rain Risk
                  </div>
                  <div
                    className={`font-mono-num text-base font-medium mt-0.5 ${
                      weather.rain_probability_pct >= 50
                        ? "text-[#B5492B]"
                        : "text-[#242722]"
                    }`}
                  >
                    {weather.rain_probability_pct}%
                  </div>
                </div>
                <div className="bg-[#F4F2EC] border border-[#DCD9D0] rounded-[7px] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] text-[#62665E]">
                    <Wind className="w-3 h-3" />
                    Wind
                  </div>
                  <div className="font-mono-num text-base font-medium text-[#242722] mt-0.5">
                    {weather.wind_kph} km/h
                  </div>
                </div>
              </div>

              {/* Trigger & Fallback */}
              <div className="space-y-2 text-xs border-t border-[#DCD9D0] pt-3">
                <div>
                  <span className="font-medium text-[#53574F]">Fallback Venue: </span>
                  <span className="text-[#242722]">{weather.fallback_venue}</span>
                </div>
                <div>
                  <span className="font-medium text-[#53574F]">Trigger: </span>
                  <span className="text-[#4D5149]">{weather.trigger_threshold}</span>
                </div>
                <div>
                  <span className="font-medium text-[#53574F]">Mitigation: </span>
                  <span className="text-[#4D5149]">{weather.contingency_plan}</span>
                </div>
              </div>

              {/* Interactive Contingency Readiness Actions */}
              <div className="border-t border-[#DCD9D0] pt-3 space-y-2.5">
                {(() => {
                  const doneCount = weather.actions.filter((a) => a.completed).length;
                  const totalCount = weather.actions.length;
                  const pct =
                    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100;
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                        <span>
                          Contingency Readiness ({doneCount}/{totalCount})
                        </span>
                        <span className="text-[#242722] font-medium">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            pct === 100
                              ? "bg-[#78816A]"
                              : weather.risk_level === "high"
                                ? "bg-[#D76543]"
                                : "bg-[#A97126]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}
                <div className="space-y-1.5">
                  {weather.actions.map((act) => (
                    <label
                      key={act.id}
                      className="flex items-start gap-2.5 p-2 rounded-[6px] hover:bg-[#ECE9E0]/50 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={act.completed}
                        onChange={() => handleToggleWeatherAction(act.id)}
                        className="mt-0.5 accent-[#242722] cursor-pointer"
                      />
                      <span className="text-xs leading-snug">
                        <span
                          className={
                            act.completed
                              ? "line-through text-[#62665E]"
                              : "text-[#242722]"
                          }
                        >
                          {act.label}
                        </span>
                        <span className="block text-[11px] text-[#62665E]">
                          {act.owner}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Risk Register with Severity & Status Filters */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DCD9D0] pb-3">
          <div className="flex items-center gap-3">
            <h2 className="font-editorial text-2xl font-medium text-[#242722]">
              Risk Register
            </h2>
            {matrixCell && (
              <button
                type="button"
                onClick={() => setMatrixCell(null)}
                className="inline-flex items-center gap-1 text-xs font-mono-num px-2 py-0.5 rounded-[5px] bg-[#242722] text-[#FAF9F5] cursor-pointer"
              >
                I:{matrixCell.impact} × P:{matrixCell.probability}
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#787C73] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search risks..."
                aria-label="Search risks"
                className="h-8 pl-8 pr-7 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] placeholder:text-[#787C73] w-44 sm:w-52 focus:outline-none focus:border-[#242722]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#787C73] hover:text-[#242722] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Severity Filter */}
            <div className="flex items-center gap-1 bg-[#ECE9E0] p-1 rounded-[7px] border border-[#DCD9D0]">
              {(
                [
                  ["all", "All Levels"],
                  ["high", "High"],
                  ["medium", "Medium"],
                  ["low", "Low"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSeverityFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                    severityFilter === key
                      ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                      : "text-[#53574F] hover:text-[#242722]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-[#ECE9E0] p-1 rounded-[7px] border border-[#DCD9D0]">
              {(
                [
                  ["all", "All Status"],
                  ["open", "Open"],
                  ["resolved", "Resolved"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === key
                      ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                      : "text-[#53574F] hover:text-[#242722]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-24 rounded-[8px] skeleton-shimmer" />
            <div className="h-24 rounded-[8px] skeleton-shimmer" />
          </div>
        ) : enrichedRisks.length === 0 ? (
          <EmptyState
            title="No risks recorded"
            description="Run a risk check above to evaluate capacity, budget, schedule, and safety."
          />
        ) : filteredRisks.length === 0 ? (
          <EmptyState
            title="No risks match current filters"
            description="Adjust search, severity, status, or matrix cell selection to see all risks."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setSeverityFilter("all");
                  setStatusFilter("all");
                  setSearchQuery("");
                  setMatrixCell(null);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="surface-card divide-y divide-[#DCD9D0] overflow-hidden">
            {filteredRisks.map((r) => {
              const isPassed = r.status === "passed";
              const tone =
                r.level === "high"
                  ? "burnt"
                  : r.level === "medium"
                    ? "ochre"
                    : "olive";

              return (
                <div
                  key={r.id}
                  className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 transition-colors ${
                    r.resolved ? "bg-[#F4F2EC]/50" : "hover:bg-[#ECE9E0]/25"
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#62665E]">
                      <Badge tone={tone}>
                        {r.level === "high" ? (
                          <ShieldAlert className="w-3 h-3" />
                        ) : r.level === "medium" ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <ShieldCheck className="w-3 h-3" />
                        )}
                        {r.level === "high"
                          ? "High Risk"
                          : r.level === "medium"
                            ? "Medium Risk"
                            : "Low Risk"}
                      </Badge>
                      <span className="font-mono-num text-[11px] text-[#242722]">
                        Score {r.score} (I:{r.impact} × P:{r.probability})
                      </span>
                      <span>·</span>
                      <span>{r.risk_category || "Operations"}</span>
                      <span>·</span>
                      <span className={r.resolved ? "text-[#565E4A]" : "text-[#B5492B]"}>
                        {r.resolved ? "Resolved" : "Open"}
                      </span>
                    </div>

                    <h3 className="text-[15px] font-medium text-[#242722]">
                      {r.title}
                    </h3>
                    {r.explanation && (
                      <p className="text-[13px] text-[#4D5149]">{r.explanation}</p>
                    )}
                    {r.suggested_correction && (
                      <p className="text-xs text-[#242722] pt-0.5">
                        <span className="font-medium text-[#53574F] mr-1.5">
                          Mitigation:
                        </span>
                        {r.suggested_correction}
                      </p>
                    )}
                  </div>

                  {!isPassed && (
                    <Button
                      size="sm"
                      variant={r.acknowledged ? "ghost" : "secondary"}
                      disabled={acknowledgingId === r.id}
                      onClick={() => handleToggleAck(r.id)}
                      className="shrink-0 self-start"
                    >
                      {r.acknowledged ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reopen
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Resolve
                        </>
                      )}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
