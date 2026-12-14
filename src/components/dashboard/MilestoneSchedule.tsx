import type { MilestoneSummary } from "../../types/operations";
import { formatShortDate } from "../../lib/format";
import { Badge, type BadgeTone } from "../ui/Badge";

interface MilestoneScheduleProps {
  milestones: MilestoneSummary[];
  onInspectEvent: (eventId: number) => void;
}

const statusMeta: Record<string, { label: string; tone: BadgeTone; dot: string }> = {
  blocked: {
    label: "Blocked",
    tone: "burnt",
    dot: "bg-[#D76543] ring-4 ring-[#F7E8E3]",
  },
  at_risk: {
    label: "At Risk",
    tone: "ochre",
    dot: "bg-[#A97126] ring-4 ring-[#F6EDE0]",
  },
  on_track: {
    label: "On Track",
    tone: "olive",
    dot: "bg-[#78816A] ring-2 ring-[#FAF9F5]",
  },
  upcoming: {
    label: "Scheduled",
    tone: "neutral",
    dot: "bg-[#787C73] ring-2 ring-[#FAF9F5]",
  },
};

export function MilestoneSchedule({
  milestones,
  onInspectEvent,
}: MilestoneScheduleProps) {
  return (
    <section aria-labelledby="milestones-heading" className="space-y-4">
      <div className="border-b border-[#DCD9D0] pb-3">
        <h2
          id="milestones-heading"
          className="font-editorial text-[22px] leading-7 font-medium text-[#242722]"
        >
          Upcoming Milestones
        </h2>
      </div>

      <div className="surface-card p-4 sm:p-5">
        <ol className="relative border-l border-[#C9C5BA] ml-2 space-y-5">
          {milestones.map((m) => {
            const meta = statusMeta[m.status] ?? statusMeta.upcoming;
            return (
              <li
                key={m.id}
                className="pl-5 relative group rounded-[6px] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full transition-transform duration-150 group-hover:scale-125 ${meta.dot}`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] font-medium text-[#53574F]">
                    {formatShortDate(m.due_date)} · {m.time_label}
                  </span>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </div>

                <p className="text-[13px] font-medium text-[#242722] mt-1 leading-snug">
                  {m.title}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#787C73] mt-0.5">
                  <button
                    type="button"
                    onClick={() => onInspectEvent(m.event_id)}
                    className="text-[#53574F] hover:text-[#D76543] underline decoration-[#C9C5BA] underline-offset-2 transition-colors cursor-pointer"
                  >
                    {m.event_name}
                  </button>
                  <span>·</span>
                  <span>{m.owner_role}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
