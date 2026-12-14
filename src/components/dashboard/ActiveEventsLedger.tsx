import { useMemo, useState } from "react";
import {
  Search,
  ArrowUpRight,
  ShieldCheck,
  ShieldX,
  Clock3,
  ArrowUpDown,
} from "lucide-react";
import type { EventSummary } from "../../types/operations";
import { formatINR, formatShortDate } from "../../lib/format";
import { Badge, type BadgeTone } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";

interface ActiveEventsLedgerProps {
  events: EventSummary[];
  onInspectEvent: (eventId: number) => void;
}

type SortKey = "date" | "budget" | "burn";

const verificationMeta: Record<string, { label: string; tone: BadgeTone }> = {
  verified: { label: "Verified", tone: "olive" },
  failed: { label: "Failed", tone: "burnt" },
  needs_review: { label: "Needs Review", tone: "ochre" },
};

export function ActiveEventsLedger({
  events,
  onInspectEvent,
}: ActiveEventsLedgerProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("date");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = events.filter((ev) => {
      const matchesStatus =
        statusFilter === "all" || ev.verification_status === statusFilter;
      const matchesQuery =
        !q ||
        ev.name.toLowerCase().includes(q) ||
        ev.code.toLowerCase().includes(q) ||
        ev.venue_name.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.event_type.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === "budget") {
        return b.allocated_budget - a.allocated_budget;
      }
      if (sortBy === "burn") {
        const burnA = a.allocated_budget > 0 ? a.actual_expenditure / a.allocated_budget : 0;
        const burnB = b.allocated_budget > 0 ? b.actual_expenditure / b.allocated_budget : 0;
        return burnB - burnA;
      }
      return a.event_date.localeCompare(b.event_date);
    });
  }, [events, query, statusFilter, sortBy]);

  return (
    <section aria-labelledby="events-ledger-heading" className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-[#DCD9D0] pb-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="events-ledger-heading"
            className="font-editorial text-[24px] leading-7 font-medium text-[#242722]"
          >
            Active Events
          </h2>
          <span className="font-mono-num text-xs text-[#787C73]">
            ({filtered.length})
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#787C73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter events or venues..."
              aria-label="Filter active events"
              className="h-9 sm:h-8 pl-8 pr-3 w-full sm:w-56 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] placeholder:text-[#787C73] focus:outline-none focus:border-[#242722] transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex gap-2">
            <select
              aria-label="Filter by verification status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 sm:h-8 px-2.5 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] focus:outline-none focus:border-[#242722] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="failed">Failed</option>
              <option value="needs_review">Needs Review</option>
              <option value="verified">Verified</option>
            </select>

            <div className="relative flex items-center">
              <ArrowUpDown className="w-3 h-3 text-[#787C73] absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Sort events"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-9 sm:h-8 w-full pl-7 pr-2.5 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] focus:outline-none focus:border-[#242722] cursor-pointer"
              >
                <option value="date">Sort: Date</option>
                <option value="budget">Sort: Budget</option>
                <option value="burn">Sort: Spend %</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching events"
          description="Try clearing the search term or verification status filter."
          action={
            <Button
              size="sm"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile & Tablet Stacked Cards (< lg) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-3">
            {filtered.map((ev) => {
              const burnPct =
                ev.allocated_budget > 0
                  ? Math.round((ev.actual_expenditure / ev.allocated_budget) * 100)
                  : 0;
              const totalTasks = ev.pending_tasks + ev.completed_tasks;
              const meta = verificationMeta[ev.verification_status] ?? {
                label: ev.verification_status,
                tone: "neutral" as BadgeTone,
              };

              return (
                <article
                  key={ev.id}
                  onClick={() => onInspectEvent(ev.id)}
                  className="surface-card hover-lift p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-medium text-[15px] text-[#242722]">
                        {ev.name}
                      </h3>
                      <p className="text-xs text-[#787C73] mt-0.5">{ev.venue_name}</p>
                    </div>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#DCD9D0] text-xs">
                    <div>
                      <span className="text-[#787C73] block">Schedule</span>
                      <span className="font-mono-num text-[#242722]">
                        {formatShortDate(ev.event_date)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#787C73] block">Tasks</span>
                      <span className="font-mono-num text-[#242722]">
                        {ev.completed_tasks}/{totalTasks} done
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono-num text-xs">
                      <span className="text-[#242722]">
                        {formatINR(ev.actual_expenditure)} / {formatINR(ev.allocated_budget)}
                      </span>
                      <span className="text-[#53574F]">{burnPct}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          burnPct > 90 ? "bg-[#D76543]" : "bg-[#78816A]"
                        }`}
                        style={{ width: `${Math.min(burnPct, 100)}%` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Production Ledger Table (>= lg) */}
          <div className="hidden lg:block surface-card overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/55 text-[11px] font-mono-num uppercase tracking-[0.07em] text-[#53574F]">
                  <th className="py-3 px-4 font-medium">Event</th>
                  <th className="py-3 px-4 font-medium">Date &amp; Venue</th>
                  <th className="py-3 px-4 font-medium">Budget</th>
                  <th className="py-3 px-4 font-medium">Tasks</th>
                  <th className="py-3 px-4 font-medium">Verification</th>
                  <th className="py-3 px-4 font-medium text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD9D0] text-[13px]">
                {filtered.map((ev) => {
                  const burnPct =
                    ev.allocated_budget > 0
                      ? Math.round((ev.actual_expenditure / ev.allocated_budget) * 100)
                      : 0;
                  const totalTasks = ev.pending_tasks + ev.completed_tasks;
                  const taskDonePct =
                    totalTasks > 0 ? Math.round((ev.completed_tasks / totalTasks) * 100) : 0;
                  const meta = verificationMeta[ev.verification_status] ?? {
                    label: ev.verification_status,
                    tone: "neutral" as BadgeTone,
                  };
                  const capExceeded =
                    ev.venue_capacity !== null && ev.expected_attendees > ev.venue_capacity;

                  return (
                    <tr
                      key={ev.id}
                      onClick={() => onInspectEvent(ev.id)}
                      className="group hover:bg-[#ECE9E0]/50 transition-colors duration-150 cursor-pointer"
                    >
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-medium text-[#242722] group-hover:text-[#D76543] transition-colors">
                          {ev.name}
                        </div>
                        <div className="text-[12px] text-[#787C73] mt-0.5">
                          {ev.event_type}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono-num text-[12px] text-[#242722]">
                          {formatShortDate(ev.event_date)} · {ev.start_time}–{ev.end_time}
                        </div>
                        <div className="text-[12px] text-[#53574F] mt-0.5">
                          {ev.venue_name}
                          {ev.location && ev.location !== ev.venue_name
                            ? ` · ${ev.location}`
                            : ""}
                        </div>
                        <div
                          className={`font-mono-num text-[11px] mt-0.5 ${
                            capExceeded ? "text-[#D76543] font-medium" : "text-[#787C73]"
                          }`}
                        >
                          {ev.expected_attendees} attendees
                          {ev.venue_capacity !== null ? ` / ${ev.venue_capacity} cap` : ""}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono-num text-[12px] text-[#242722]">
                          {formatINR(ev.actual_expenditure)}{" "}
                          <span className="text-[#787C73]">
                            / {formatINR(ev.allocated_budget)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 w-24 bg-[#ECE9E0] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                burnPct > 90 ? "bg-[#D76543]" : "bg-[#78816A]"
                              }`}
                              style={{ width: `${Math.min(burnPct, 100)}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-[11px] text-[#53574F]">
                            {burnPct}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top font-mono-num text-[12px]">
                        <div className="text-[#242722]">{ev.pending_tasks} pending</div>
                        <div className="text-[11px] text-[#787C73] mt-0.5">
                          {ev.completed_tasks}/{totalTasks} ({taskDonePct}%)
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <Badge tone={meta.tone}>
                          {ev.verification_status === "verified" ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : ev.verification_status === "failed" ? (
                            <ShieldX className="w-3 h-3" />
                          ) : (
                            <Clock3 className="w-3 h-3" />
                          )}
                          {meta.label}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectEvent(ev.id);
                          }}
                        >
                          Inspect
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
