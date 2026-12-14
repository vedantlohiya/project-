import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutGrid,
  CalendarPlus,
  Layers,
  Activity,
  ShieldCheck,
  GitCompareArrows,
  FileText,
  Menu,
  X,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { SystemStatus } from "../../types/operations";
import { Button } from "../ui/Button";

export type NavKey =
  | "dashboard"
  | "create"
  | "workspace"
  | "activity"
  | "verification"
  | "impact"
  | "report";

interface NavItem {
  key: NavKey;
  label: string;
  phase?: string;
  enabled: boolean;
  icon: ReactNode;
}

const navGroups: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Operations",
    items: [
      {
        key: "dashboard",
        label: "Dashboard",
        enabled: true,
        icon: <LayoutGrid className="w-4 h-4" />,
      },
      {
        key: "create",
        label: "Create Event",
        enabled: true,
        icon: <CalendarPlus className="w-4 h-4" />,
      },
      {
        key: "workspace",
        label: "Event Workspace",
        enabled: true,
        icon: <Layers className="w-4 h-4" />,
      },
    ],
  },
  {
    heading: "Workflows",
    items: [
      {
        key: "activity",
        label: "Agent War Room",
        enabled: true,
        icon: <Activity className="w-4 h-4" />,
      },
      {
        key: "verification",
        label: "Risk Analysis",
        enabled: true,
        icon: <ShieldCheck className="w-4 h-4" />,
      },
      {
        key: "impact",
        label: "What-if Lab",
        enabled: true,
        icon: <GitCompareArrows className="w-4 h-4" />,
      },
      {
        key: "report",
        label: "Final Report",
        enabled: true,
        icon: <FileText className="w-4 h-4" />,
      },
    ],
  },
];

interface AppShellProps {
  activeNav: NavKey;
  onSelectNav: (key: NavKey) => void;
  system: SystemStatus | null;
  onRefresh: () => void;
  isRefreshing: boolean;
  children: ReactNode;
}

export function AppShell({
  activeNav,
  onSelectNav,
  system,
  onRefresh,
  isRefreshing,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const closeDrawerBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    closeDrawerBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const renderRail = (isCompact: boolean, isMobile = false) => (
    <div className="flex flex-col h-full justify-between p-3.5">
      <div className="space-y-6">
        {!isMobile && (
          <div
            className={`flex items-center ${
              isCompact ? "justify-center" : "justify-end px-1"
            }`}
          >
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={isCompact ? "Expand sidebar" : "Collapse sidebar"}
              title={isCompact ? "Expand sidebar" : "Collapse sidebar"}
              className="p-1.5 rounded-[6px] text-[#787C73] hover:text-[#242722] hover:bg-[#ECE9E0] transition-colors cursor-pointer"
            >
              {isCompact ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        )}

        {navGroups.map((group) => (
          <div key={group.heading} className="space-y-1.5">
            {!isCompact && (
              <p className="px-2.5 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#787C73]">
                {group.heading}
              </p>
            )}
            <nav aria-label={group.heading} className="space-y-1">
              {group.items.map((item) => {
                const isActive = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!item.enabled}
                    aria-disabled={!item.enabled}
                    title={
                      item.enabled
                        ? item.label
                        : `${item.label} — Scheduled for ${item.phase}`
                    }
                    onClick={() => {
                      if (item.enabled) {
                        onSelectNav(item.key);
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`group relative w-full flex items-center ${
                      isCompact ? "justify-center px-2" : "justify-between px-2.5"
                    } gap-2 py-2.5 sm:py-2 rounded-[7px] text-[13px] font-medium transition-all duration-150 text-left ${
                      isActive
                        ? "bg-[#242722] text-[#FAF9F5] shadow-xs"
                        : item.enabled
                          ? "text-[#242722] hover:bg-[#ECE9E0] hover:translate-x-[1px] cursor-pointer"
                          : "text-[#787C73]/60 cursor-not-allowed"
                    }`}
                  >
                    {isActive && !isCompact && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D76543]"
                      />
                    )}
                    <span
                      className={`flex items-center gap-2.5 min-w-0 ${
                        isActive && !isCompact ? "pl-1" : ""
                      }`}
                    >
                      <span className="shrink-0 transition-transform duration-150 group-hover:scale-105">
                        {item.icon}
                      </span>
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isCompact && item.phase && (
                      <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#ECE9E0] text-[#787C73] border border-[#DCD9D0]">
                        {item.phase}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F2EC] text-[#242722]">
      {/* Editorial Top Masthead */}
      <header className="sticky top-0 z-30 h-14 bg-[#FAF9F5]/90 backdrop-blur-sm border-b border-[#DCD9D0] px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-[7px] border border-[#DCD9D0] bg-[#FAF9F5] text-[#242722] hover:bg-[#ECE9E0] cursor-pointer transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectNav("dashboard")}
            className="flex items-baseline gap-2.5 min-w-0 cursor-pointer group text-left"
          >
            <span className="font-mono-num text-[13px] font-semibold tracking-[0.14em] text-[#242722] group-hover:text-[#D76543] transition-colors">
              AGENT TRIO
            </span>
            <span className="hidden sm:inline-block h-3.5 w-px bg-[#C9C5BA] self-center" />
            <span className="hidden sm:inline font-editorial italic text-[17px] text-[#53574F] truncate">
              The Production Desk
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{isRefreshing ? "Syncing" : "Refresh"}</span>
          </Button>
          <Button
            size="sm"
            variant="accent"
            onClick={() => onSelectNav("create")}
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>New Event</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Collapsible Desktop Production Rail */}
        <aside
          className={`hidden lg:block shrink-0 border-r border-[#DCD9D0] bg-[#FAF9F5]/80 transition-[width] duration-200 ease-out ${
            collapsed ? "w-[70px]" : "w-60"
          }`}
        >
          <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
            {renderRail(collapsed, false)}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="animate-backdrop fixed inset-0 z-50 lg:hidden flex bg-[#242722]/35 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="animate-drawer-left w-72 max-w-[85vw] bg-[#FAF9F5] border-r border-[#DCD9D0] h-full flex flex-col shadow-xl"
            >
              <div className="h-14 px-4 border-b border-[#DCD9D0] flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-xs font-semibold tracking-[0.14em]">
                    AGENT TRIO
                  </span>
                  <span className="font-editorial italic text-sm text-[#53574F]">
                    Desk
                  </span>
                </div>
                <button
                  ref={closeDrawerBtnRef}
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-[6px] border border-[#DCD9D0] text-[#53574F] hover:text-[#242722] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{renderRail(false, true)}</div>
            </aside>
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 max-w-[1400px] mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
