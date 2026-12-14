import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Columns2,
  GitCompareArrows,
  Loader2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  ChangeProposal,
  EventDetail,
  EventSummary,
} from "../types/operations";
import {
  approveChangeProposal,
  deleteChangeProposal,
  fetchChangeProposals,
  fetchEventDetail,
  simulateChangeImpact,
} from "../lib/api";
import { computeDurationHours } from "../lib/localStore";
import { formatINR, formatRelativeTimestamp } from "../lib/format";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";

interface ChangeImpactPageProps {
  events: EventSummary[];
  onChangeApproved: () => void;
  onOpenEventWorkspace: (eventId: number) => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

export function ChangeImpactPage({
  events,
  onChangeApproved,
  onOpenEventWorkspace,
  onNotify,
}: ChangeImpactPageProps) {
  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 0);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [proposals, setProposals] = useState<ChangeProposal[]>([]);
  const [selectedProposalId, setSelectedProposalId] = useState<number | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<[number | null, number | null]>([
    null,
    null,
  ]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [approvingId, setApprovingId] = useState<number | null>(null);

  // Simulator Inputs
  const [scenarioName, setScenarioName] = useState("");
  const [budgetItemId, setBudgetItemId] = useState<string>("new");
  const [targetCategory, setTargetCategory] = useState("Venue & Staging Cost");
  const [costDelta, setCostDelta] = useState("0");
  const [newBudget, setNewBudget] = useState("");
  const [newAttendees, setNewAttendees] = useState("");
  const [durationHours, setDurationHours] = useState("");
  const [altVenueName, setAltVenueName] = useState("");
  const [altVenueCapacity, setAltVenueCapacity] = useState("");
  const [venueCostDelta, setVenueCostDelta] = useState("0");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const activeEvent = events.find((e) => e.id === selectedEventId) ?? events[0];

  async function loadData(evId: number) {
    if (!evId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [evDetail, propList] = await Promise.all([
        fetchEventDetail(evId),
        fetchChangeProposals(evId),
      ]);
      setDetail(evDetail);
      setProposals(propList);
      setSelectedProposalId(propList[0]?.id ?? null);
      setCompareIds([propList[0]?.id ?? null, propList[1]?.id ?? null]);

      setNewBudget(String(evDetail.summary.allocated_budget));
      setNewAttendees(String(evDetail.summary.expected_attendees));
      setDurationHours(
        String(
          computeDurationHours(
            evDetail.summary.start_time,
            evDetail.summary.end_time
          )
        )
      );
      setAltVenueName("");
      setAltVenueCapacity(
        evDetail.summary.venue_capacity !== null
          ? String(evDetail.summary.venue_capacity)
          : ""
      );
      setVenueCostDelta("0");
      setCostDelta("0");
      setBudgetItemId(
        evDetail.budget_items[0] ? String(evDetail.budget_items[0].id) : "new"
      );
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to load simulation lab."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCompareMode(false);
    if (activeEvent) {
      loadData(activeEvent.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEvent?.id]);

  function applyQuickPreset(
    preset: "guests_plus_15" | "indoor_backup" | "overtime_2h" | "trim_10"
  ) {
    if (!detail) return;
    const baseBudget = detail.summary.allocated_budget;
    const baseGuests = detail.summary.expected_attendees;
    const baseDur = computeDurationHours(
      detail.summary.start_time,
      detail.summary.end_time
    );

    setFormError(null);
    if (preset === "guests_plus_15") {
      const bumpedGuests = Math.round((baseGuests * 1.15) / 10) * 10;
      setScenarioName("Guest Surge (+15%)");
      setNewBudget(String(baseBudget));
      setNewAttendees(String(bumpedGuests));
      setDurationHours(String(baseDur));
      setAltVenueName("");
      setAltVenueCapacity(
        detail.summary.venue_capacity !== null
          ? String(detail.summary.venue_capacity)
          : ""
      );
      setVenueCostDelta("0");
      setCostDelta(String(Math.round((bumpedGuests - baseGuests) * 150)));
      setReason("Proportional catering & stewarding for +15% attendance");
    } else if (preset === "indoor_backup") {
      setScenarioName("Indoor Auditorium Fallback");
      setNewBudget(String(baseBudget + 15000));
      setNewAttendees(String(baseGuests));
      setDurationHours(String(baseDur));
      setAltVenueName("Main Indoor Auditorium (Block A)");
      setAltVenueCapacity(String(Math.max(baseGuests + 100, 950)));
      setVenueCostDelta("15000");
      setCostDelta("0");
      setReason("Weather contingency indoor venue relocation");
    } else if (preset === "overtime_2h") {
      setScenarioName("Extended Schedule (+2h)");
      setNewBudget(String(baseBudget));
      setNewAttendees(String(baseGuests));
      setDurationHours(String(baseDur + 2));
      setAltVenueName("");
      setAltVenueCapacity(
        detail.summary.venue_capacity !== null
          ? String(detail.summary.venue_capacity)
          : ""
      );
      setVenueCostDelta("0");
      setCostDelta("0");
      setReason("2-hour extension for crew, sound curfew, and utilities");
    } else if (preset === "trim_10") {
      const reduced = Math.round((baseBudget * 0.9) / 1000) * 1000;
      setScenarioName("Cost Optimization (-10%)");
      setNewBudget(String(reduced));
      setNewAttendees(String(baseGuests));
      setDurationHours(String(baseDur));
      setAltVenueName("");
      setAltVenueCapacity(
        detail.summary.venue_capacity !== null
          ? String(detail.summary.venue_capacity)
          : ""
      );
      setVenueCostDelta("0");
      setCostDelta(String(-Math.round((baseBudget - reduced) * 0.8)));
      setReason("Trim non-essential staging & hospitality extras by 10%");
    }
  }

  async function handleSimulate(e: FormEvent) {
    e.preventDefault();
    if (!detail || simulating) return;
    setFormError(null);

    const deltaNum = Number(costDelta || 0);
    if (!Number.isInteger(deltaNum)) {
      setFormError("Cost adjustment must be a whole INR number.");
      return;
    }
    const venueDeltaNum = Number(venueCostDelta || 0);
    if (!Number.isInteger(venueDeltaNum)) {
      setFormError("Venue fee delta must be a whole INR number.");
      return;
    }
    const parsedBudget = newBudget.trim() ? Number(newBudget) : undefined;
    if (
      parsedBudget !== undefined &&
      (!Number.isInteger(parsedBudget) || parsedBudget <= 0)
    ) {
      setFormError("Event budget must be a positive whole number.");
      return;
    }
    const parsedAttendees = newAttendees.trim() ? Number(newAttendees) : undefined;
    if (
      parsedAttendees !== undefined &&
      (!Number.isInteger(parsedAttendees) || parsedAttendees < 1)
    ) {
      setFormError("Expected guest count must be at least 1.");
      return;
    }
    const parsedDuration = durationHours.trim() ? Number(durationHours) : undefined;
    if (
      parsedDuration !== undefined &&
      (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 48)
    ) {
      setFormError("Event duration must be between 1 and 48 hours.");
      return;
    }
    const parsedAltCap = altVenueCapacity.trim()
      ? Number(altVenueCapacity)
      : undefined;
    if (
      parsedAltCap !== undefined &&
      (!Number.isInteger(parsedAltCap) || parsedAltCap < 1)
    ) {
      setFormError("Alternative venue capacity must be a positive whole number.");
      return;
    }

    setSimulating(true);
    try {
      const proposal = await simulateChangeImpact(detail.summary.id, {
        scenario_name: scenarioName.trim() || undefined,
        budget_item_id: budgetItemId === "new" ? undefined : Number(budgetItemId),
        target_category: budgetItemId === "new" ? targetCategory.trim() : "",
        cost_delta: deltaNum,
        new_allocated_budget: parsedBudget,
        new_expected_attendees: parsedAttendees,
        duration_hours: parsedDuration,
        alt_venue_name: altVenueName.trim() || undefined,
        alt_venue_capacity: parsedAltCap,
        venue_cost_delta: venueDeltaNum,
        reason: reason.trim(),
      });
      const nextList = [proposal, ...proposals];
      setProposals(nextList);
      setSelectedProposalId(proposal.id);
      if (nextList.length >= 2) {
        setCompareIds([nextList[0].id, nextList[1].id]);
      }
      setScenarioName("");
      onNotify(
        "info",
        `Saved simulated scenario "${proposal.data.scenario_name}". Live event data unchanged until approved.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Simulation failed.";
      setFormError(msg);
      onNotify("error", msg);
    } finally {
      setSimulating(false);
    }
  }

  async function handleApprove(proposalId: number) {
    if (!detail || approvingId !== null) return;
    setApprovingId(proposalId);
    try {
      const updated = await approveChangeProposal(detail.summary.id, proposalId);
      setProposals((prev) => prev.map((p) => (p.id === proposalId ? updated : p)));
      await loadData(detail.summary.id);
      setSelectedProposalId(proposalId);
      onChangeApproved();
      onNotify("success", "Scenario approved and applied to live event.");
    } catch (err: unknown) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to approve scenario."
      );
    } finally {
      setApprovingId(null);
    }
  }

  async function handleDeleteScenario(proposalId: number) {
    if (!detail) return;
    await deleteChangeProposal(detail.summary.id, proposalId);
    const remaining = proposals.filter((p) => p.id !== proposalId);
    setProposals(remaining);
    if (selectedProposalId === proposalId) {
      setSelectedProposalId(remaining[0]?.id ?? null);
    }
    onNotify("info", "Draft scenario deleted.");
  }

  const activeProposal =
    proposals.find((p) => p.id === selectedProposalId) ?? proposals[0] ?? null;

  const compareA = proposals.find((p) => p.id === compareIds[0]) ?? proposals[0] ?? null;
  const compareB = proposals.find((p) => p.id === compareIds[1]) ?? proposals[1] ?? null;

  const currentDuration = detail
    ? computeDurationHours(detail.summary.start_time, detail.summary.end_time)
    : 4;

  const budgetMin = detail ? Math.max(10000, Math.round((detail.summary.allocated_budget * 0.5) / 5000) * 5000) : 10000;
  const budgetMax = detail ? Math.max(budgetMin + 50000, Math.round((detail.summary.allocated_budget * 1.75) / 5000) * 5000) : 300000;
  const guestsMin = detail ? Math.max(20, Math.round((detail.summary.expected_attendees * 0.3) / 10) * 10) : 20;
  const guestsMax = detail ? Math.max(guestsMin + 100, Math.round((detail.summary.expected_attendees * 1.8) / 10) * 10) : 1500;

  const inputClass =
    "w-full bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] px-3 py-1.5 text-[13px] text-[#242722] focus:outline-none focus:border-[#242722]";

  return (
    <div className="animate-panel space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#DCD9D0] pb-5">
        <div>
          <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.08] font-normal text-[#242722]">
            What-if Simulation Lab
          </h1>
          <p className="text-xs text-[#62665E] mt-1">
            Test budget, attendance, duration, and venue scenarios before committing changes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select event"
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

          {proposals.length >= 2 && (
            <Button
              size="sm"
              variant={compareMode ? "primary" : "secondary"}
              onClick={() => setCompareMode((m) => !m)}
            >
              <Columns2 className="w-3.5 h-3.5" />
              {compareMode ? "Exit Compare" : "Compare Scenarios"}
            </Button>
          )}

          {activeEvent && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpenEventWorkspace(activeEvent.id)}
            >
              Open Workspace
            </Button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="space-y-4">
          <div className="h-44 rounded-[8px] skeleton-shimmer" />
          <div className="h-52 rounded-[8px] skeleton-shimmer" />
        </div>
      ) : !detail ? (
        <EmptyState
          title="No events available"
          description="Create an event first to model budget, duration, guest, or venue scenarios."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive Sliders + Presets Scenario Builder */}
          <form
            onSubmit={handleSimulate}
            className="xl:col-span-5 surface-card p-5 space-y-4"
          >
            <div className="border-b border-[#DCD9D0] pb-2.5 flex items-center justify-between">
              <h2 className="font-editorial text-xl font-medium text-[#242722]">
                Scenario Builder
              </h2>
              <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                Simulated Draft
              </span>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                Quick Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["guests_plus_15", "+15% Guests"],
                    ["indoor_backup", "Indoor Fallback"],
                    ["overtime_2h", "+2h Overtime"],
                    ["trim_10", "Trim Budget 10%"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyQuickPreset(key)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-[6px] border border-[#DCD9D0] bg-[#F4F2EC] hover:bg-[#ECE9E0] text-[#242722] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {formError && (
              <div className="text-xs text-[#B5492B] bg-[#F7E8E3] border border-[#D76543] rounded-[6px] p-2.5">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#242722] mb-1">
                Scenario Name
              </label>
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="e.g., Indoor Auditorium Contingency"
                className={inputClass}
              />
            </div>

            {/* Sliders + Synced Numeric Inputs */}
            <div className="space-y-3.5 pt-1">
              {/* Budget Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#242722]">
                    Event Budget (₹)
                  </label>
                  <span className="font-mono-num text-[11px] text-[#62665E]">
                    Live: {formatINR(detail.summary.allocated_budget)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label="Adjust event budget"
                    min={budgetMin}
                    max={budgetMax}
                    step={5000}
                    value={Math.min(budgetMax, Math.max(budgetMin, Number(newBudget) || budgetMin))}
                    onChange={(e) => setNewBudget(e.target.value)}
                    className="flex-1 accent-[#242722] cursor-pointer"
                  />
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    className="w-28 bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1 text-xs font-mono-num text-right text-[#242722]"
                  />
                </div>
              </div>

              {/* Guest Count Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#242722]">
                    Expected Guest Count
                  </label>
                  <span className="font-mono-num text-[11px] text-[#62665E]">
                    Live: {detail.summary.expected_attendees}
                    {detail.summary.venue_capacity !== null
                      ? ` / ${detail.summary.venue_capacity} cap`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label="Adjust expected guest count"
                    min={guestsMin}
                    max={guestsMax}
                    step={10}
                    value={Math.min(guestsMax, Math.max(guestsMin, Number(newAttendees) || guestsMin))}
                    onChange={(e) => setNewAttendees(e.target.value)}
                    className="flex-1 accent-[#242722] cursor-pointer"
                  />
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={newAttendees}
                    onChange={(e) => setNewAttendees(e.target.value)}
                    className="w-28 bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1 text-xs font-mono-num text-right text-[#242722]"
                  />
                </div>
              </div>

              {/* Event Duration Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#242722]">
                    Event Duration (hours)
                  </label>
                  <span className="font-mono-num text-[11px] text-[#62665E]">
                    Live: {currentDuration}h (±₹3,500/hr est.)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label="Adjust event duration"
                    min={1}
                    max={24}
                    step={0.5}
                    value={Math.min(24, Math.max(1, Number(durationHours) || currentDuration))}
                    onChange={(e) => setDurationHours(e.target.value)}
                    className="flex-1 accent-[#242722] cursor-pointer"
                  />
                  <input
                    type="number"
                    min={1}
                    max={48}
                    step={0.5}
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    className="w-28 bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1 text-xs font-mono-num text-right text-[#242722]"
                  />
                </div>
              </div>
            </div>

            {/* Category Cost Adjustment */}
            <div className="border-t border-[#DCD9D0] pt-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242722] mb-1">
                    Cost Category
                  </label>
                  <select
                    value={budgetItemId}
                    onChange={(e) => setBudgetItemId(e.target.value)}
                    className={inputClass}
                  >
                    {detail.budget_items.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.category} ({formatINR(b.planned_amount)})
                      </option>
                    ))}
                    <option value="new">+ New Adjustment Line</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#242722] mb-1">
                    Category Cost Delta (₹)
                  </label>
                  <input
                    type="number"
                    step={1}
                    value={costDelta}
                    onChange={(e) => setCostDelta(e.target.value)}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
              </div>

              {budgetItemId === "new" && (
                <div>
                  <label className="block text-xs font-medium text-[#242722] mb-1">
                    New Category Label
                  </label>
                  <input
                    type="text"
                    value={targetCategory}
                    onChange={(e) => setTargetCategory(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}
            </div>

            {/* Alternative Venue Inputs */}
            <div className="border-t border-[#DCD9D0] pt-3 space-y-3">
              <p className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                Alternative Venue (Optional)
              </p>
              <div>
                <label className="block text-xs font-medium text-[#242722] mb-1">
                  Alternative Venue Name
                </label>
                <input
                  type="text"
                  value={altVenueName}
                  onChange={(e) => setAltVenueName(e.target.value)}
                  placeholder={`Current: ${detail.summary.venue_name}`}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242722] mb-1">
                    Venue Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={altVenueCapacity}
                    onChange={(e) => setAltVenueCapacity(e.target.value)}
                    placeholder="e.g., 950"
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242722] mb-1">
                    Venue Fee Delta (₹)
                  </label>
                  <input
                    type="number"
                    step={1}
                    value={venueCostDelta}
                    onChange={(e) => setVenueCostDelta(e.target.value)}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#242722] mb-1">
                Scenario Notes
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Add overflow hall and extend curfew by 1 hour"
                className={inputClass}
              />
            </div>

            <Button
              type="submit"
              variant="accent"
              className="w-full"
              disabled={simulating}
            >
              {simulating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running Simulation...
                </>
              ) : (
                <>
                  <GitCompareArrows className="w-4 h-4" />
                  Save Simulated Scenario
                </>
              )}
            </Button>
          </form>

          {/* Right: Saved Scenarios + Side-by-Side Comparison / Results */}
          <div className="xl:col-span-7 space-y-5">
            {proposals.length > 0 && (
              <div className="surface-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-lg font-medium text-[#242722]">
                    Saved Scenarios ({proposals.length})
                  </h3>
                  <span className="text-[11px] text-[#62665E]">
                    Select a scenario to inspect or apply
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {proposals.map((prop) => {
                    const isSelected = activeProposal?.id === prop.id;
                    const isApproved = prop.status === "approved";
                    return (
                      <div
                        key={prop.id}
                        className={`rounded-[8px] border p-3 transition-colors flex items-start justify-between gap-2 ${
                          isSelected
                            ? "border-[#242722] bg-[#ECE9E0]/65"
                            : "border-[#DCD9D0] bg-[#FAF9F5] hover:bg-[#ECE9E0]/35"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProposalId(prop.id);
                            setCompareMode(false);
                          }}
                          className="text-left flex-1 min-w-0 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#242722] truncate">
                              {prop.data.scenario_name || `Scenario #${prop.id}`}
                            </span>
                            <Badge tone={isApproved ? "olive" : "ochre"}>
                              {isApproved ? "Approved" : "Simulated"}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[#53574F] truncate mt-1">
                            {prop.data.impact_summary}
                          </p>
                          <span className="font-mono-num text-[10px] text-[#62665E]">
                            {formatRelativeTimestamp(prop.created_at)}
                          </span>
                        </button>

                        {!isApproved && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScenario(prop.id)}
                            aria-label="Delete draft scenario"
                            className="p-1 text-[#787C73] hover:text-[#D76543] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Side-by-Side Scenario Comparison */}
            {compareMode && compareA && compareB ? (
              <div className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD9D0] pb-3">
                  <h3 className="font-editorial text-xl font-medium text-[#242722]">
                    Scenario Comparison
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select Scenario A"
                      value={compareA.id}
                      onChange={(e) =>
                        setCompareIds([Number(e.target.value), compareIds[1]])
                      }
                      className="h-8 px-2.5 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px]"
                    >
                      {proposals.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.data.scenario_name || `Scenario #${p.id}`}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-[#62665E]">vs</span>
                    <select
                      aria-label="Select Scenario B"
                      value={compareB.id}
                      onChange={(e) =>
                        setCompareIds([compareIds[0], Number(e.target.value)])
                      }
                      className="h-8 px-2.5 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px]"
                    >
                      {proposals.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.data.scenario_name || `Scenario #${p.id}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/50 font-mono-num text-[10px] uppercase text-[#53574F]">
                        <th className="py-2.5 px-3">Metric</th>
                        <th className="py-2.5 px-3">
                          {compareA.data.scenario_name || `Scenario #${compareA.id}`}
                        </th>
                        <th className="py-2.5 px-3">
                          {compareB.data.scenario_name || `Scenario #${compareB.id}`}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCD9D0] font-mono-num">
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">State</td>
                        <td className="py-2.5 px-3">
                          <Badge tone={compareA.status === "approved" ? "olive" : "ochre"}>
                            {compareA.status === "approved" ? "Approved" : "Simulated Draft"}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge tone={compareB.status === "approved" ? "olive" : "ochre"}>
                            {compareB.status === "approved" ? "Approved" : "Simulated Draft"}
                          </Badge>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Event Budget</td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {formatINR(compareA.data.after_budget)}
                        </td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {formatINR(compareB.data.after_budget)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Projected Remaining</td>
                        <td
                          className={`py-2.5 px-3 font-medium ${
                            compareA.data.after_remaining < 0
                              ? "text-[#D76543]"
                              : "text-[#565E4A]"
                          }`}
                        >
                          {formatINR(compareA.data.after_remaining)}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium ${
                            compareB.data.after_remaining < 0
                              ? "text-[#D76543]"
                              : "text-[#565E4A]"
                          }`}
                        >
                          {formatINR(compareB.data.after_remaining)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Expected Guests</td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {compareA.data.after_attendees}
                        </td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {compareB.data.after_attendees}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Duration</td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {compareA.data.after_duration_hours ?? currentDuration}h
                        </td>
                        <td className="py-2.5 px-3 text-[#242722]">
                          {compareB.data.after_duration_hours ?? currentDuration}h
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Venue</td>
                        <td className="py-2.5 px-3 font-sans text-[#242722]">
                          {compareA.data.after_venue_name || detail.summary.venue_name}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-[#242722]">
                          {compareB.data.after_venue_name || detail.summary.venue_name}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-sans text-[#53574F]">Risk Status</td>
                        <td className="py-2.5 px-3">
                          {compareA.data.risk_findings.length === 0 ? (
                            <span className="text-[#565E4A]">Clear</span>
                          ) : (
                            <span className="text-[#B5492B]">
                              {compareA.data.risk_findings.length} warning(s)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {compareB.data.risk_findings.length === 0 ? (
                            <span className="text-[#565E4A]">Clear</span>
                          ) : (
                            <span className="text-[#B5492B]">
                              {compareB.data.risk_findings.length} warning(s)
                            </span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : !activeProposal ? (
              <EmptyState
                title="No scenario simulated yet"
                description="Choose a quick preset or adjust budget, guests, duration, or venue on the left to preview impact."
              />
            ) : (
              <div key={activeProposal.id} className="animate-panel space-y-5">
                {/* Explicit Simulated vs Approved Banner */}
                <div
                  className={`border rounded-[10px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    activeProposal.status === "approved"
                      ? "border-[#C9D1BE] bg-[#E9ECE4]/80"
                      : "border-[#E5D0B1] bg-[#F6EDE0]/90"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={activeProposal.status === "approved" ? "olive" : "ochre"}
                      >
                        {activeProposal.status === "approved" ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved &amp; Applied
                          </>
                        ) : (
                          "Simulated Draft — Live Event Unchanged"
                        )}
                      </Badge>
                      <span className="text-xs font-semibold text-[#242722]">
                        {activeProposal.data.scenario_name || `Scenario #${activeProposal.id}`}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#242722]">
                      {activeProposal.data.impact_summary}
                    </p>
                  </div>

                  {activeProposal.status !== "approved" && (
                    <Button
                      variant="primary"
                      disabled={approvingId === activeProposal.id}
                      onClick={() => handleApprove(activeProposal.id)}
                      className="shrink-0"
                    >
                      {approvingId === activeProposal.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Applying...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Approve &amp; Apply
                        </>
                      )}
                    </Button>
                  )}
                </div>

                {/* Before-and-After Visual Budget Comparison */}
                <div className="surface-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD9D0] pb-2.5">
                    <h3 className="font-editorial text-lg font-medium text-[#242722]">
                      Before vs. After Budget Comparison
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-[#53574F]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#C9C5BA]" />
                        Approved Baseline
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#242722]" />
                        Simulated
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D76543]" />
                        Shortfall
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const rows = [
                      {
                        label: "Budget Ceiling",
                        before: activeProposal.data.before_budget,
                        after: activeProposal.data.after_budget,
                        alert: false,
                      },
                      {
                        label: "Planned Spend",
                        before: activeProposal.data.before_planned_total,
                        after: activeProposal.data.after_planned_total,
                        alert:
                          activeProposal.data.after_planned_total >
                          activeProposal.data.after_budget,
                      },
                      {
                        label: "Remaining Buffer",
                        before: Math.max(0, activeProposal.data.before_remaining),
                        after: Math.max(0, activeProposal.data.after_remaining),
                        rawBefore: activeProposal.data.before_remaining,
                        rawAfter: activeProposal.data.after_remaining,
                        alert: activeProposal.data.after_remaining < 0,
                      },
                    ];
                    const maxBar = Math.max(
                      1,
                      ...rows.flatMap((r) => [Math.abs(r.before), Math.abs(r.after)])
                    );
                    const pct = (v: number) => Math.min(100, Math.round((Math.abs(v) / maxBar) * 100));

                    return (
                      <div className="space-y-3.5">
                        {rows.map((row) => {
                          const dispBefore = row.rawBefore ?? row.before;
                          const dispAfter = row.rawAfter ?? row.after;
                          return (
                            <div key={row.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[#242722]">
                                  {row.label}
                                </span>
                                <span className="font-mono-num text-[11px] flex items-center gap-1.5">
                                  <span className="text-[#62665E]">
                                    {formatINR(dispBefore)}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#62665E]" />
                                  <span
                                    className={
                                      row.alert
                                        ? "text-[#D76543] font-semibold"
                                        : "text-[#242722] font-semibold"
                                    }
                                  >
                                    {formatINR(dispAfter)}
                                  </span>
                                </span>
                              </div>
                              <div className="space-y-1">
                                <div className="h-2 bg-[#ECE9E0] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#C9C5BA] rounded-full"
                                    style={{ width: `${pct(row.before)}%` }}
                                  />
                                </div>
                                <div className="h-2 bg-[#ECE9E0] rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      row.alert ? "bg-[#D76543]" : "bg-[#242722]"
                                    }`}
                                    style={{
                                      width: `${
                                        row.alert && row.after === 0
                                          ? 100
                                          : pct(row.after)
                                      }%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#DCD9D0] text-xs">
                    <div>
                      <span className="block text-[10px] font-mono-num uppercase text-[#62665E]">
                        Guests
                      </span>
                      <div className="font-mono-num mt-0.5 text-[#242722]">
                        {activeProposal.data.before_attendees} →{" "}
                        <strong>{activeProposal.data.after_attendees}</strong>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-mono-num uppercase text-[#62665E]">
                        Duration
                      </span>
                      <div className="font-mono-num mt-0.5 text-[#242722]">
                        {activeProposal.data.before_duration_hours ?? currentDuration}h →{" "}
                        <strong>
                          {activeProposal.data.after_duration_hours ?? currentDuration}h
                        </strong>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-mono-num uppercase text-[#62665E]">
                        Venue
                      </span>
                      <div className="mt-0.5 text-[#242722] truncate">
                        {activeProposal.data.after_venue_name || detail.summary.venue_name}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Risks & Recommendations */}
                {activeProposal.data.risk_findings.length > 0 && (
                  <div className="border border-[#D76543] bg-[#F7E8E3] rounded-[9px] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#242722]">
                      <ShieldAlert className="w-4 h-4 text-[#D76543]" />
                      Projected Risk Warnings
                    </div>
                    <ul className="space-y-1 text-xs text-[#242722] list-disc pl-5">
                      {activeProposal.data.risk_findings.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="surface-card p-4 space-y-2">
                    <h3 className="font-editorial text-lg font-medium text-[#242722]">
                      Rebalancing
                    </h3>
                    {activeProposal.data.rebalancing_suggestions.length === 0 ? (
                      <p className="text-xs text-[#62665E]">
                        No budget shortfall detected.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[#4D5149] list-disc pl-4">
                        {activeProposal.data.rebalancing_suggestions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="surface-card p-4 space-y-2">
                    <h3 className="font-editorial text-lg font-medium text-[#242722]">
                      Affected Tasks
                    </h3>
                    {activeProposal.data.affected_tasks.length === 0 ? (
                      <p className="text-xs text-[#62665E]">No task conflicts flagged.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[#4D5149] list-disc pl-4">
                        {activeProposal.data.affected_tasks.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {activeProposal.data.affected_categories.length > 0 && (
                  <div className="surface-card p-4 space-y-2">
                    <h3 className="font-editorial text-lg font-medium text-[#242722]">
                      Category Cost Breakdown
                    </h3>
                    {activeProposal.data.affected_categories.map((cat, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 border-t border-[#DCD9D0] first:border-t-0"
                      >
                        <div>
                          <span className="font-medium text-[#242722]">
                            {cat.category}
                          </span>
                          {cat.note && (
                            <span className="text-[#62665E] ml-2">({cat.note})</span>
                          )}
                        </div>
                        <div className="font-mono-num flex items-center gap-2">
                          <span className="text-[#62665E]">
                            {formatINR(cat.before_planned)}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[#62665E]" />
                          <span className="font-medium text-[#242722]">
                            {formatINR(cat.after_planned)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
