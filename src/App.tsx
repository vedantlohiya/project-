import { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import type { DashboardResponse, EventDetail } from "./types/operations";
import {
  fetchDashboard,
  fetchEventDetail,
  toggleAcknowledgeCheck,
} from "./lib/api";
import { AppShell, type NavKey } from "./components/layout/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { CreateEventPage } from "./pages/CreateEventPage";
import { EventOverviewPage } from "./pages/EventOverviewPage";
import { AgentActivityPage } from "./pages/AgentActivityPage";
import { VerificationCentrePage } from "./pages/VerificationCentrePage";
import { ChangeImpactPage } from "./pages/ChangeImpactPage";
import { FinalReportPage } from "./pages/FinalReportPage";
import { EventBriefingDrawer } from "./components/dashboard/EventBriefingDrawer";
import { Button } from "./components/ui/Button";
import { ToastShelf, type ToastMessage } from "./components/ui/Toast";

type ActiveView =
  | "dashboard"
  | "create"
  | "eventOverview"
  | "activity"
  | "verification"
  | "impact"
  | "report";

export function App() {
  const [activeNav, setActiveNav] = useState<NavKey>("dashboard");
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [activeEventDetail, setActiveEventDetail] = useState<EventDetail | null>(null);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((tone: ToastMessage["tone"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const payload = await fetchDashboard();
      setDashboard(payload);
      if (isManual) {
        pushToast("info", "Workspace refreshed.");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Unable to load workspace data.";
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const openEventWorkspace = useCallback(
    async (targetId: number) => {
      setSelectedEventId(null);
      try {
        const detail = await fetchEventDetail(targetId);
        setActiveEventDetail(detail);
        setActiveNav("workspace");
        setActiveView("eventOverview");
      } catch (err: unknown) {
        pushToast(
          "error",
          err instanceof Error ? err.message : "Failed to load event workspace."
        );
      }
    },
    [pushToast]
  );

  const handleSelectNav = useCallback(
    async (key: NavKey) => {
      setActiveNav(key);
      setSelectedEventId(null);
      if (key === "dashboard") {
        setActiveView("dashboard");
        setActiveEventDetail(null);
      } else if (key === "create") {
        setActiveView("create");
      } else if (key === "workspace") {
        const targetId = activeEventDetail?.summary.id ?? dashboard?.events[0]?.id;
        if (targetId) {
          await openEventWorkspace(targetId);
        } else {
          setActiveView("create");
        }
      } else if (key === "activity") {
        setActiveView("activity");
      } else if (key === "verification") {
        setActiveView("verification");
      } else if (key === "impact") {
        setActiveView("impact");
      } else if (key === "report") {
        setActiveView("report");
      }
    },
    [activeEventDetail?.summary.id, dashboard?.events, openEventWorkspace]
  );

  const handleEventCreated = useCallback(
    (created: EventDetail) => {
      setActiveEventDetail(created);
      setActiveView("eventOverview");
      setActiveNav("dashboard");
      pushToast("success", `${created.summary.name} created.`);
      loadDashboard(false);
    },
    [loadDashboard, pushToast]
  );

  const handleToggleAcknowledge = useCallback(
    async (checkId: number) => {
      setAcknowledgingId(checkId);
      try {
        const updated = await toggleAcknowledgeCheck(checkId);
        const refreshed = await fetchDashboard();
        setDashboard(refreshed);
        pushToast(
          "success",
          updated.acknowledged ? "Alert acknowledged." : "Alert reopened."
        );
      } catch (err: unknown) {
        pushToast(
          "error",
          err instanceof Error ? err.message : "Failed to update check status."
        );
      } finally {
        setAcknowledgingId(null);
      }
    },
    [pushToast]
  );

  return (
    <>
      <AppShell
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        system={dashboard?.system ?? null}
        onRefresh={() => loadDashboard(true)}
        isRefreshing={refreshing}
      >
        {activeView === "create" ? (
          <CreateEventPage
            onBackToDashboard={() => handleSelectNav("dashboard")}
            onEventCreated={handleEventCreated}
          />
        ) : activeView === "eventOverview" && activeEventDetail ? (
          <EventOverviewPage
            event={activeEventDetail}
            onEventUpdated={(updated) => {
              setActiveEventDetail(updated);
              loadDashboard(false);
            }}
            onBackToDashboard={() => handleSelectNav("dashboard")}
            onCreateAnother={() => handleSelectNav("create")}
            onNotify={pushToast}
          />
        ) : activeView === "activity" && dashboard ? (
          <AgentActivityPage
            events={dashboard.events}
            onOpenEventWorkspace={openEventWorkspace}
          />
        ) : activeView === "verification" && dashboard ? (
          <VerificationCentrePage
            events={dashboard.events}
            system={dashboard.system}
            onVerificationChanged={() => loadDashboard(false)}
            onOpenEventWorkspace={openEventWorkspace}
            onNotify={pushToast}
          />
        ) : activeView === "impact" && dashboard ? (
          <ChangeImpactPage
            events={dashboard.events}
            onChangeApproved={() => loadDashboard(false)}
            onOpenEventWorkspace={openEventWorkspace}
            onNotify={pushToast}
          />
        ) : activeView === "report" && dashboard ? (
          <FinalReportPage
            events={dashboard.events}
            onOpenEventWorkspace={openEventWorkspace}
          />
        ) : loading && !dashboard ? (
          <div className="space-y-6">
            <div className="h-10 w-80 rounded-[6px] skeleton-shimmer" />
            <div className="h-28 w-full rounded-[10px] skeleton-shimmer" />
            <div className="h-64 w-full rounded-[10px] skeleton-shimmer" />
          </div>
        ) : error && !dashboard ? (
          <div className="border border-[#D76543] bg-[#F7E8E3] rounded-[8px] p-6 max-w-xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#D76543] shrink-0 mt-0.5" />
              <div className="space-y-3">
                <div>
                  <h2 className="font-editorial text-xl font-medium text-[#242722]">
                    Unable to Load Workspace
                  </h2>
                  <p className="text-[13px] text-[#53574F] mt-1">{error}</p>
                </div>
                <Button variant="primary" size="sm" onClick={() => loadDashboard(true)}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </Button>
              </div>
            </div>
          </div>
        ) : dashboard ? (
          <DashboardPage
            data={dashboard}
            onInspectEvent={(eventId) => setSelectedEventId(eventId)}
            onToggleAcknowledge={handleToggleAcknowledge}
            acknowledgingId={acknowledgingId}
          />
        ) : null}
      </AppShell>

      <EventBriefingDrawer
        eventId={selectedEventId}
        onClose={() => setSelectedEventId(null)}
        onOpenOverview={(detail) => {
          setSelectedEventId(null);
          setActiveEventDetail(detail);
          setActiveNav("workspace");
          setActiveView("eventOverview");
        }}
      />

      <ToastShelf
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />
    </>
  );
}

export default App;
