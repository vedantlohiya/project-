import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  User,
} from "lucide-react";
import type { EventDetail } from "../../types/operations";
import { formatShortDate } from "../../lib/format";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";

interface EventTimelineTabProps {
  event: EventDetail;
  busy: boolean;
  onUpdateTaskStatus: (taskId: number, status: string) => void;
}

type TimelineFilter = "all" | "completed" | "pending" | "delayed";

interface TimelineEntry {
  id: string;
  kind: "milestone" | "task";
  sourceId: number;
  title: string;
  date: string;
  timeLabel?: string;
  owner: string;
  stage: "Pre-Production" | "Technical & Vendor Lock" | "Load-In & Safety" | "Show Day";
  state: "completed" | "pending" | "delayed";
  rawStatus: string;
  priority?: string;
  dependency?: string | null;
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 0;
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}

function classifyStage(
  itemDate: string,
  eventDate: string
): TimelineEntry["stage"] {
  const daysBefore = daysBetween(itemDate, eventDate);
  if (daysBefore <= 0) return "Show Day";
  if (daysBefore <= 2) return "Load-In & Safety";
  if (daysBefore <= 5) return "Technical & Vendor Lock";
  return "Pre-Production";
}

const STAGE_ORDER: TimelineEntry["stage"][] = [
  "Pre-Production",
  "Technical & Vendor Lock",
  "Load-In & Safety",
  "Show Day",
];

export function EventTimelineTab({
  event,
  busy,
  onUpdateTaskStatus,
}: EventTimelineTabProps) {
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const [activeStage, setActiveStage] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const entries = useMemo<TimelineEntry[]>(() => {
    const list: TimelineEntry[] = [];

    for (const m of event.milestones) {
      const isDelayed =
        m.status === "blocked" ||
        m.status === "at_risk" ||
        (m.due_date < todayIso && m.status !== "on_track");
      const state: TimelineEntry["state"] =
        m.status === "on_track"
          ? "completed"
          : isDelayed
            ? "delayed"
            : "pending";
      list.push({
        id: `m-${m.id}`,
        kind: "milestone",
        sourceId: m.id,
        title: m.title,
        date: m.due_date,
        timeLabel: m.time_label,
        owner: m.owner_role,
        stage: classifyStage(m.due_date, event.summary.event_date),
        state,
        rawStatus: m.status,
      });
    }

    for (const t of event.tasks) {
      const normalized = t.status === "pending" ? "todo" : t.status;
      const isDelayed =
        normalized === "blocked" ||
        (t.due_at < todayIso && normalized !== "completed");
      const state: TimelineEntry["state"] =
        normalized === "completed"
          ? "completed"
          : isDelayed
            ? "delayed"
            : "pending";
      list.push({
        id: `t-${t.id}`,
        kind: "task",
        sourceId: t.id,
        title: t.title,
        date: t.due_at,
        owner: t.owner,
        stage: classifyStage(t.due_at, event.summary.event_date),
        state,
        rawStatus: normalized,
        priority: t.priority,
        dependency: t.dependency_label,
      });
    }

    // Add Show Day anchor entry
    list.push({
      id: "event-showday",
      kind: "milestone",
      sourceId: 0,
      title: `${event.summary.name} — Doors & Live Production`,
      date: event.summary.event_date,
      timeLabel: `${event.summary.start_time}–${event.summary.end_time}`,
      owner: "Production Desk",
      stage: "Show Day",
      state: event.summary.verification_status === "verified" ? "completed" : "pending",
      rawStatus: "show_day",
    });

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [event, todayIso]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      completed: entries.filter((e) => e.state === "completed").length,
      pending: entries.filter((e) => e.state === "pending").length,
      delayed: entries.filter((e) => e.state === "delayed").length,
    }),
    [entries]
  );

  const visibleEntries = useMemo(() => {
    return entries.filter((e) => {
      if (filter !== "all" && e.state !== filter) return false;
      if (activeStage !== "all" && e.stage !== activeStage) return false;
      return true;
    });
  }, [entries, filter, activeStage]);

  const selectedEntry =
    entries.find((e) => e.id === selectedId) ?? visibleEntries[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Stage Navigation Strip */}
      <section className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[22px] font-medium text-[#242722]">
              Event Timeline
            </h2>
            <p className="text-xs text-[#62665E] mt-0.5">
              Preparation stages, milestones, and task deadlines leading to{" "}
              <span className="font-mono-num text-[#242722]">
                {formatShortDate(event.summary.event_date)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#ECE9E0] p-1 rounded-[8px] border border-[#DCD9D0]">
            {(
              [
                ["all", `All (${counts.all})`],
                ["completed", `Completed (${counts.completed})`],
                ["pending", `Pending (${counts.pending})`],
                ["delayed", `Delayed (${counts.delayed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-colors whitespace-nowrap cursor-pointer ${
                  filter === key
                    ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                    : "text-[#53574F] hover:text-[#242722]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Overall Schedule Completion Bar */}
        {counts.all > 0 && (() => {
          const completedPct = Math.round((counts.completed / counts.all) * 100);
          const pendingPct = Math.round((counts.pending / counts.all) * 100);
          const delayedPct = Math.max(0, 100 - completedPct - pendingPct);
          return (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
                <span className="text-[#53574F]">
                  Schedule Progress · <strong className="text-[#242722]">{completedPct}% complete</strong>
                </span>
                <span className="flex items-center gap-3 text-[#62665E]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-[2px] bg-[#78816A]" />
                    {counts.completed} completed
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-[2px] bg-[#A97126]" />
                    {counts.pending} pending
                  </span>
                  {counts.delayed > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#B5492B] font-medium">
                      <span className="w-2 h-2 rounded-[2px] bg-[#D76543]" />
                      {counts.delayed} delayed
                    </span>
                  )}
                </span>
              </div>
              <div className="h-2 w-full bg-[#ECE9E0] rounded-full overflow-hidden flex">
                {completedPct > 0 && (
                  <div
                    className="h-full bg-[#78816A] transition-all duration-500"
                    style={{ width: `${completedPct}%` }}
                  />
                )}
                {pendingPct > 0 && (
                  <div
                    className="h-full bg-[#A97126]/70 transition-all duration-500"
                    style={{ width: `${pendingPct}%` }}
                  />
                )}
                {delayedPct > 0 && (
                  <div
                    className="h-full bg-[#D76543] transition-all duration-500"
                    style={{ width: `${delayedPct}%` }}
                  />
                )}
              </div>
            </div>
          );
        })()}

        {/* Interactive Preparation Stages Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {STAGE_ORDER.map((stageName, idx) => {
            const stageItems = entries.filter((e) => e.stage === stageName);
            const doneCount = stageItems.filter((e) => e.state === "completed").length;
            const delayedCount = stageItems.filter((e) => e.state === "delayed").length;
            const isSelected = activeStage === stageName;

            return (
              <button
                key={stageName}
                type="button"
                onClick={() =>
                  setActiveStage((prev) => (prev === stageName ? "all" : stageName))
                }
                className={`text-left p-3 rounded-[8px] border transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#242722] bg-[#242722] text-[#FAF9F5]"
                    : "border-[#DCD9D0] bg-[#F4F2EC]/70 text-[#242722] hover:bg-[#ECE9E0]/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono-num text-[10px] uppercase tracking-[0.1em] ${
                      isSelected ? "text-[#C9C5BA]" : "text-[#62665E]"
                    }`}
                  >
                    Stage 0{idx + 1}
                  </span>
                  {delayedCount > 0 && (
                    <span
                      className={`font-mono-num text-[10px] font-medium ${
                        isSelected ? "text-[#F7B8A4]" : "text-[#B5492B]"
                      }`}
                    >
                      {delayedCount} delayed
                    </span>
                  )}
                </div>
                <div className="text-[13px] font-medium mt-1 truncate">{stageName}</div>
                <div
                  className={`font-mono-num text-[11px] mt-1 ${
                    isSelected ? "text-[#DCD9D0]" : "text-[#53574F]"
                  }`}
                >
                  {doneCount}/{stageItems.length} complete
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Timeline + Selected Detail Inspector */}
      {visibleEntries.length === 0 ? (
        <EmptyState
          title="No timeline items match this filter"
          description="Clear the stage or status filter to view the full event schedule."
          action={
            <Button
              size="sm"
              onClick={() => {
                setFilter("all");
                setActiveStage("all");
              }}
            >
              Show Full Timeline
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Chronological Timeline Rail */}
          <div className="xl:col-span-8 surface-card p-5">
            <ol className="relative border-l border-[#DCD9D0] ml-3 space-y-4">
              {visibleEntries.map((item) => {
                const isSelected = selectedEntry?.id === item.id;
                const dotColor =
                  item.state === "completed"
                    ? "bg-[#78816A] border-[#78816A]"
                    : item.state === "delayed"
                      ? "bg-[#D76543] border-[#D76543]"
                      : "bg-[#FAF9F5] border-[#A97126]";
                return (
                  <li key={item.id} className="pl-6 relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[6.5px] top-3.5 w-3 h-3 rounded-full border-2 ${dotColor}`}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left p-3.5 rounded-[8px] border transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[#242722] bg-[#ECE9E0]/55"
                          : "border-[#DCD9D0] bg-[#FAF9F5] hover:bg-[#ECE9E0]/35"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-[#62665E]">
                          <span className="font-mono-num text-[#242722] font-medium">
                            {formatShortDate(item.date)}
                          </span>
                          {item.timeLabel && (
                            <span className="font-mono-num">{item.timeLabel}</span>
                          )}
                          <span>·</span>
                          <span>{item.stage}</span>
                          <span>·</span>
                          <span className="capitalize">{item.kind}</span>
                        </div>
                        <Badge
                          tone={
                            item.state === "completed"
                              ? "olive"
                              : item.state === "delayed"
                                ? "burnt"
                                : "ochre"
                          }
                        >
                          {item.state === "completed" ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : item.state === "delayed" ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {item.state === "completed"
                            ? "Completed"
                            : item.state === "delayed"
                              ? "Delayed"
                              : "Pending"}
                        </Badge>
                      </div>

                      <p className="text-[14px] font-medium text-[#242722] mt-1.5">
                        {item.title}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#53574F]">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-[#787C73]" />
                          {item.owner}
                        </span>
                        {item.dependency && (
                          <span className="text-[#62665E]">
                            Depends on: {item.dependency}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Right Inspector Card */}
          {selectedEntry && (
            <aside className="xl:col-span-4 surface-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#DCD9D0] pb-3">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.1em] text-[#62665E]">
                  {selectedEntry.kind === "milestone" ? "Milestone Detail" : "Task Deadline"}
                </span>
                <Flag className="w-3.5 h-3.5 text-[#787C73]" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-editorial text-xl font-medium text-[#242722] leading-snug">
                  {selectedEntry.title}
                </h3>
                <p className="text-xs text-[#62665E]">{selectedEntry.stage}</p>
              </div>

              <dl className="space-y-2.5 text-xs border-t border-[#DCD9D0] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#62665E] inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Target Date
                  </dt>
                  <dd className="font-mono-num text-[#242722] font-medium">
                    {formatShortDate(selectedEntry.date)}
                    {selectedEntry.timeLabel ? ` · ${selectedEntry.timeLabel}` : ""}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#62665E] inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    Owner
                  </dt>
                  <dd className="text-[#242722] font-medium">{selectedEntry.owner}</dd>
                </div>
                {selectedEntry.priority && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#62665E]">Priority</dt>
                    <dd className="capitalize text-[#242722] font-medium">
                      {selectedEntry.priority}
                    </dd>
                  </div>
                )}
              </dl>

              {selectedEntry.kind === "task" && selectedEntry.sourceId > 0 && (
                <div className="border-t border-[#DCD9D0] pt-4 space-y-2">
                  <p className="text-[11px] font-medium text-[#53574F]">
                    Update Task Status
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant={
                        selectedEntry.rawStatus === "completed" ? "primary" : "secondary"
                      }
                      disabled={busy}
                      onClick={() =>
                        onUpdateTaskStatus(selectedEntry.sourceId, "completed")
                      }
                    >
                      Mark Done
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        selectedEntry.rawStatus === "in_progress" ? "primary" : "secondary"
                      }
                      disabled={busy}
                      onClick={() =>
                        onUpdateTaskStatus(selectedEntry.sourceId, "in_progress")
                      }
                    >
                      In Progress
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        selectedEntry.rawStatus === "todo" ? "primary" : "secondary"
                      }
                      disabled={busy}
                      onClick={() => onUpdateTaskStatus(selectedEntry.sourceId, "todo")}
                    >
                      Pending
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        selectedEntry.rawStatus === "blocked" ? "accent" : "secondary"
                      }
                      disabled={busy}
                      onClick={() =>
                        onUpdateTaskStatus(selectedEntry.sourceId, "blocked")
                      }
                    >
                      Flag Blocked
                    </Button>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
