import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ArrowUpRight,
  ShieldAlert,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import type { AttentionItem } from "../../types/operations";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";

interface AttentionQueueProps {
  items: AttentionItem[];
  onInspectEvent: (eventId: number) => void;
  onToggleAcknowledge: (checkId: number) => Promise<void>;
  acknowledgingId: number | null;
}

interface EventAlertGroup {
  eventId: number;
  eventName: string;
  items: AttentionItem[];
}

export function AttentionQueue({
  items,
  onInspectEvent,
  onToggleAcknowledge,
  acknowledgingId,
}: AttentionQueueProps) {
  const [showAcknowledged, setShowAcknowledged] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [openDetails, setOpenDetails] = useState<Record<number, boolean>>({});

  const visibleItems = useMemo(
    () => (showAcknowledged ? items : items.filter((item) => !item.acknowledged)),
    [items, showAcknowledged]
  );

  const grouped = useMemo<EventAlertGroup[]>(() => {
    const map = new Map<number, EventAlertGroup>();
    for (const item of visibleItems) {
      let group = map.get(item.event_id);
      if (!group) {
        group = {
          eventId: item.event_id,
          eventName: item.event_name,
          items: [],
        };
        map.set(item.event_id, group);
      }
      group.items.push(item);
    }
    return Array.from(map.values());
  }, [visibleItems]);

  const openCount = items.filter((item) => !item.acknowledged).length;

  function toggleItemDetails(id: number) {
    setOpenDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <section aria-labelledby="attention-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#DCD9D0] pb-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="attention-heading"
            className="font-editorial text-[24px] leading-7 font-medium text-[#242722]"
          >
            Requires Attention
          </h2>
          {openCount > 0 && (
            <span className="font-mono-num text-xs font-medium text-[#B5492B]">
              {openCount} open
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 bg-[#ECE9E0] p-1 rounded-[8px] border border-[#DCD9D0]">
            <button
              type="button"
              onClick={() => setShowAcknowledged(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-all cursor-pointer ${
                !showAcknowledged
                  ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                  : "text-[#53574F] hover:text-[#242722]"
              }`}
            >
              Open ({openCount})
            </button>
            <button
              type="button"
              onClick={() => setShowAcknowledged(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-all cursor-pointer ${
                showAcknowledged
                  ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                  : "text-[#53574F] hover:text-[#242722]"
              }`}
            >
              All ({items.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#53574F] hover:text-[#242722] bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] cursor-pointer transition-colors"
          >
            <span>{expanded ? "Collapse" : "Expand"}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      <div className="collapsible-grid" data-open={expanded} aria-hidden={!expanded}>
        <div
          className={`collapsible-inner ${
            expanded ? "" : "invisible pointer-events-none"
          }`}
        >
          {grouped.length === 0 ? (
            <EmptyState
              title="No open alerts"
              description="All verification items have been reviewed."
            />
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => (
                <div
                  key={group.eventId}
                  className="surface-card overflow-hidden divide-y divide-[#DCD9D0]"
                >
                  {/* Event Group Header */}
                  <div className="px-4 sm:px-5 py-2.5 bg-[#ECE9E0]/55 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onInspectEvent(group.eventId)}
                      className="text-[13px] font-semibold text-[#242722] hover:text-[#D76543] transition-colors cursor-pointer text-left truncate"
                    >
                      {group.eventName}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectEvent(group.eventId)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#53574F] hover:text-[#242722] shrink-0 cursor-pointer transition-colors"
                    >
                      Inspect Event
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Compact Alert Rows */}
                  {group.items.map((item) => {
                    const isCritical = item.severity === "critical";
                    const isBusy = acknowledgingId === item.id;
                    const isDetailOpen = Boolean(openDetails[item.id]);
                    const hasExtraDetails = Boolean(
                      item.explanation || item.suggested_correction
                    );

                    return (
                      <article
                        key={item.id}
                        className={`px-4 sm:px-5 py-3 transition-colors ${
                          item.acknowledged
                            ? "opacity-65 bg-[#F4F2EC]/70"
                            : "bg-[#FAF9F5] hover:bg-[#ECE9E0]/30"
                        }`}
                      >
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Badge
                              tone={isCritical ? "burnt" : "ochre"}
                              className="shrink-0"
                            >
                              {isCritical ? (
                                <ShieldAlert className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              {isCritical ? "Critical" : "Warning"}
                            </Badge>
                            <h3 className="text-[14px] font-medium text-[#242722] leading-snug">
                              {item.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {hasExtraDetails && (
                              <button
                                type="button"
                                onClick={() => toggleItemDetails(item.id)}
                                aria-expanded={isDetailOpen}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#53574F] hover:text-[#242722] rounded-[6px] hover:bg-[#ECE9E0]/60 transition-colors cursor-pointer"
                              >
                                Details
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                    isDetailOpen ? "rotate-180" : ""
                                  }`}
                                />
                              </button>
                            )}
                            <Button
                              size="sm"
                              variant={item.acknowledged ? "ghost" : "secondary"}
                              disabled={isBusy}
                              onClick={() => onToggleAcknowledge(item.id)}
                            >
                              {item.acknowledged ? (
                                <RotateCcw className="w-3.5 h-3.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              {isBusy
                                ? "Saving..."
                                : item.acknowledged
                                  ? "Reopen"
                                  : "Acknowledge"}
                            </Button>
                          </div>
                        </div>

                        {hasExtraDetails && isDetailOpen && (
                          <div className="mt-2.5 pt-2.5 border-t border-[#DCD9D0]/80 text-[12px] text-[#53574F] space-y-1">
                            {item.explanation && <p>{item.explanation}</p>}
                            {item.suggested_correction && (
                              <p className="text-[#242722]">
                                <span className="font-medium text-[#53574F] mr-1.5">
                                  Recommended:
                                </span>
                                {item.suggested_correction}
                              </p>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
