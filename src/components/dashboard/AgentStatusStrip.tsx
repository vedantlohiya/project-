import type { AgentActivityItem, EventSummary, SystemStatus } from "../../types/operations";
import { formatRelativeTimestamp } from "../../lib/format";
import { Badge } from "../ui/Badge";

interface AgentStatusStripProps {
  system: SystemStatus;
  activities: AgentActivityItem[];
  events: EventSummary[];
  onInspectEvent: (eventId: number) => void;
}

const agentBadgeTone: Record<string, "ink" | "olive" | "burnt"> = {
  Mastermind: "ink",
  Workhorse: "olive",
  "Devil's Advocate": "burnt",
};

export function AgentStatusStrip({
  activities,
  events,
  onInspectEvent,
}: AgentStatusStripProps) {
  const eventNames = new Map(events.map((ev) => [ev.id, ev.name]));

  return (
    <section aria-labelledby="agent-feed-heading" className="space-y-4">
      <div className="border-b border-[#DCD9D0] pb-3">
        <h2
          id="agent-feed-heading"
          className="font-editorial text-[22px] leading-7 font-medium text-[#242722]"
        >
          Recent Activity
        </h2>
      </div>

      <div className="surface-card divide-y divide-[#DCD9D0] overflow-hidden">
        {activities.map((entry) => {
          const eventLabel =
            entry.event_name || eventNames.get(entry.event_id) || "Event";

          return (
            <div
              key={entry.id}
              className="p-3.5 sm:px-4 hover:bg-[#ECE9E0]/35 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tone={agentBadgeTone[entry.agent_name] ?? "neutral"}>
                  {entry.agent_name}
                </Badge>
                <span className="font-mono-num text-[11px] text-[#787C73] shrink-0">
                  {formatRelativeTimestamp(entry.created_at)}
                </span>
              </div>

              <p className="text-[13px] font-medium text-[#242722] mt-1.5 leading-snug">
                {entry.action_summary}
              </p>

              <button
                type="button"
                onClick={() => onInspectEvent(entry.event_id)}
                className="text-[12px] text-[#53574F] hover:text-[#D76543] underline decoration-[#C9C5BA] underline-offset-2 transition-colors cursor-pointer mt-1 text-left"
              >
                {eventLabel}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
