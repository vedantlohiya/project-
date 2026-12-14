import type { CSSProperties } from "react";
import type { DashboardResponse } from "../types/operations";
import { MetricStrip } from "../components/dashboard/MetricStrip";
import { AttentionQueue } from "../components/dashboard/AttentionQueue";
import { ActiveEventsLedger } from "../components/dashboard/ActiveEventsLedger";
import { MilestoneSchedule } from "../components/dashboard/MilestoneSchedule";
import { AgentStatusStrip } from "../components/dashboard/AgentStatusStrip";

interface DashboardPageProps {
  data: DashboardResponse;
  onInspectEvent: (eventId: number) => void;
  onToggleAcknowledge: (checkId: number) => Promise<void>;
  acknowledgingId: number | null;
}

const staggerStyle = (index: number): CSSProperties =>
  ({ "--stagger": index } as CSSProperties);

export function DashboardPage({
  data,
  onInspectEvent,
  onToggleAcknowledge,
  acknowledgingId,
}: DashboardPageProps) {
  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="animate-stagger" style={staggerStyle(0)}>
        <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.1] font-normal text-[#242722]">
          Production Overview
        </h1>
      </header>

      {/* Horizontal Ruled KPI Ledger */}
      <div className="animate-stagger" style={staggerStyle(1)}>
        <MetricStrip metrics={data.metrics} />
      </div>

      {/* Prioritised Exceptions First */}
      <div className="animate-stagger" style={staggerStyle(2)}>
        <AttentionQueue
          items={data.attention_queue}
          onInspectEvent={onInspectEvent}
          onToggleAcknowledge={onToggleAcknowledge}
          acknowledgingId={acknowledgingId}
        />
      </div>

      {/* Active Events Production Table */}
      <div className="animate-stagger" style={staggerStyle(3)}>
        <ActiveEventsLedger events={data.events} onInspectEvent={onInspectEvent} />
      </div>

      {/* Split Horizon: Upcoming Milestones & Agent Trio Audit Feed */}
      <div
        className="animate-stagger grid grid-cols-1 xl:grid-cols-12 gap-8 items-start"
        style={staggerStyle(4)}
      >
        <div className="xl:col-span-7">
          <MilestoneSchedule
            milestones={data.upcoming_milestones}
            onInspectEvent={onInspectEvent}
          />
        </div>
        <div className="xl:col-span-5">
          <AgentStatusStrip
            system={data.system}
            activities={data.recent_agent_activity}
            events={data.events}
            onInspectEvent={onInspectEvent}
          />
        </div>
      </div>
    </div>
  );
}
