import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Compass,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { EventDetail, TaskItem } from "../types/operations";
import {
  createBudgetItem,
  createChecklistItem,
  createTask,
  deleteBudgetItem,
  deleteChecklistItem,
  deleteTask,
  fetchEventDetail,
  updateChecklistItem,
  updateTask,
} from "../lib/api";
import { formatINR, formatShortDate } from "../lib/format";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Badge, type BadgeTone } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { MastermindPanel } from "../components/workspace/MastermindPanel";
import { OverviewIntelligence } from "../components/workspace/OverviewIntelligence";
import { BudgetCharts } from "../components/workspace/BudgetCharts";
import { EventTimelineTab } from "../components/workspace/EventTimelineTab";
import { VenueDigitalTwinTab } from "../components/workspace/VenueDigitalTwinTab";

type WorkspaceTab =
  | "overview"
  | "schedule"
  | "digitalTwin"
  | "tasks"
  | "budget"
  | "checklist"
  | "mastermind";

interface EventOverviewPageProps {
  event: EventDetail;
  onEventUpdated: (updated: EventDetail) => void;
  onBackToDashboard: () => void;
  onCreateAnother: () => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

const TASK_STATUS_OPTIONS = [
  { value: "todo", label: "Todo" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "blocked", label: "Blocked" },
] as const;

const TASK_PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
] as const;

const statusToneMap: Record<string, BadgeTone> = {
  todo: "neutral",
  in_progress: "ochre",
  completed: "olive",
  blocked: "burnt",
};

function normalizeTaskStatus(status: string): string {
  return status === "pending" ? "todo" : status;
}

function formatStatusLabel(status: string): string {
  if (!status) return "Planning";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export function EventOverviewPage({
  event,
  onEventUpdated,
  onBackToDashboard,
  onCreateAnother,
  onNotify,
}: EventOverviewPageProps) {
  const { summary } = event;
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [busy, setBusy] = useState(false);

  // Task form + reactive filter state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskOwner, setTaskOwner] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");
  const [taskDue, setTaskDue] = useState(summary.event_date);
  const [taskStatus, setTaskStatus] = useState("todo");
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskQuery, setTaskQuery] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>("all");

  // Task inline edit state
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [editPriority, setEditPriority] = useState("medium");
  const [editDue, setEditDue] = useState("");
  const [editStatus, setEditStatus] = useState("todo");

  // Budget form state
  const [budgetCategory, setBudgetCategory] = useState("");
  const [budgetDescription, setBudgetDescription] = useState("");
  const [budgetPlanned, setBudgetPlanned] = useState("");
  const [budgetActual, setBudgetActual] = useState("");
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Checklist form state
  const [checklistTitle, setChecklistTitle] = useState("");
  const [checklistError, setChecklistError] = useState<string | null>(null);

  async function syncEvent() {
    const fresh = await fetchEventDetail(summary.id);
    onEventUpdated(fresh);
  }

  // Calculations strictly from DB records
  const totalPlanned = event.budget_items.reduce((acc, b) => acc + b.planned_amount, 0);
  const totalActual = event.budget_items.reduce((acc, b) => acc + b.actual_amount, 0);
  const remainingBudget = summary.allocated_budget - totalActual;
  const isActualOverrun = totalActual > summary.allocated_budget;
  const isPlannedOverrun = totalPlanned > summary.allocated_budget;
  const budgetBurnPct =
    summary.allocated_budget > 0
      ? Math.round((totalActual / summary.allocated_budget) * 100)
      : 0;

  const completedTasksCount = event.tasks.filter(
    (t) => normalizeTaskStatus(t.status) === "completed"
  ).length;
  const taskCompletionPct =
    event.tasks.length > 0
      ? Math.round((completedTasksCount / event.tasks.length) * 100)
      : 0;

  const completedChecklist = event.checklist_items.filter((c) => c.is_completed).length;
  const checklistPct =
    event.checklist_items.length > 0
      ? Math.round((completedChecklist / event.checklist_items.length) * 100)
      : 0;

  const filteredTasks = useMemo(() => {
    const q = taskQuery.trim().toLowerCase();
    return event.tasks.filter((task) => {
      const normalized = normalizeTaskStatus(task.status);
      const matchesStatus = taskStatusFilter === "all" || normalized === taskStatusFilter;
      const matchesQuery =
        !q ||
        task.title.toLowerCase().includes(q) ||
        task.owner.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [event.tasks, taskQuery, taskStatusFilter]);

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    setTaskError(null);
    if (taskTitle.trim().length < 2) {
      setTaskError("Task title must be at least 2 characters.");
      return;
    }
    if (!taskDue.trim()) {
      setTaskError("Due date is required.");
      return;
    }

    setBusy(true);
    try {
      await createTask(summary.id, {
        title: taskTitle.trim(),
        owner: taskOwner.trim() || "Unassigned",
        priority: taskPriority,
        due_at: taskDue.trim(),
        status: taskStatus,
      });
      await syncEvent();
      setTaskTitle("");
      setTaskOwner("");
      setTaskPriority("medium");
      setTaskStatus("todo");
      onNotify("success", "Task added.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create task.";
      setTaskError(msg);
      onNotify("error", msg);
    } finally {
      setBusy(false);
    }
  }

  function startEditTask(task: TaskItem) {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditOwner(task.owner);
    setEditPriority(task.priority);
    setEditDue(task.due_at);
    setEditStatus(normalizeTaskStatus(task.status));
  }

  async function handleSaveEditTask(taskId: number) {
    if (editTitle.trim().length < 2) {
      onNotify("error", "Task title must be at least 2 characters.");
      return;
    }
    setBusy(true);
    try {
      await updateTask(summary.id, taskId, {
        title: editTitle.trim(),
        owner: editOwner.trim() || "Unassigned",
        priority: editPriority,
        due_at: editDue.trim(),
        status: editStatus,
      });
      await syncEvent();
      setEditingTaskId(null);
      onNotify("success", "Task updated.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to update task.");
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickTaskStatus(taskId: number, status: string) {
    setBusy(true);
    try {
      await updateTask(summary.id, taskId, { status });
      await syncEvent();
      onNotify("success", "Task status updated.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTask(taskId: number) {
    setBusy(true);
    try {
      await deleteTask(summary.id, taskId);
      await syncEvent();
      onNotify("info", "Task removed.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to delete task.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBudgetItem(e: FormEvent) {
    e.preventDefault();
    setBudgetError(null);
    if (budgetCategory.trim().length < 2) {
      setBudgetError("Category is required (min 2 characters).");
      return;
    }
    const planned = Number(budgetPlanned || 0);
    const actual = Number(budgetActual || 0);
    if (!Number.isInteger(planned) || planned < 0 || !Number.isInteger(actual) || actual < 0) {
      setBudgetError("Planned and actual amounts must be non-negative whole numbers.");
      return;
    }

    setBusy(true);
    try {
      await createBudgetItem(summary.id, {
        category: budgetCategory.trim(),
        description: budgetDescription.trim(),
        planned_amount: planned,
        actual_amount: actual,
      });
      await syncEvent();
      setBudgetCategory("");
      setBudgetDescription("");
      setBudgetPlanned("");
      setBudgetActual("");
      onNotify("success", "Expense entry recorded.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to add expense.";
      setBudgetError(msg);
      onNotify("error", msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBudgetItem(itemId: number) {
    setBusy(true);
    try {
      await deleteBudgetItem(summary.id, itemId);
      await syncEvent();
      onNotify("info", "Expense entry deleted.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to delete entry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChecklistItem(e: FormEvent) {
    e.preventDefault();
    setChecklistError(null);
    if (checklistTitle.trim().length < 2) {
      setChecklistError("Checklist item must be at least 2 characters.");
      return;
    }
    setBusy(true);
    try {
      await createChecklistItem(summary.id, checklistTitle.trim());
      await syncEvent();
      setChecklistTitle("");
      onNotify("success", "Checklist item added.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to add checklist item.";
      setChecklistError(msg);
      onNotify("error", msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleChecklist(itemId: number, current: boolean) {
    setBusy(true);
    try {
      await updateChecklistItem(summary.id, itemId, !current);
      await syncEvent();
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to update checklist.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChecklist(itemId: number) {
    setBusy(true);
    try {
      await deleteChecklistItem(summary.id, itemId);
      await syncEvent();
      onNotify("info", "Checklist item removed.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to delete item.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "w-full bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] px-3 py-2 text-[13px] text-[#242722] placeholder:text-[#787C73] focus:outline-none focus:border-[#242722] transition-colors";

  return (
    <div className="animate-panel space-y-7">
      {/* Unified Workspace Header */}
      <header className="space-y-4 border-b border-[#DCD9D0] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button size="sm" variant="secondary" onClick={onBackToDashboard}>
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </Button>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setActiveTab("mastermind")}
            >
              <Compass className="w-3.5 h-3.5 text-[#D76543]" />
              Mastermind
            </Button>
            <Button size="sm" variant="ghost" onClick={onCreateAnother}>
              + New Event
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={summary.status === "planning" ? "olive" : "ink"}>
                {formatStatusLabel(summary.status)}
              </Badge>
              <Badge
                tone={
                  summary.verification_status === "verified"
                    ? "olive"
                    : summary.verification_status === "failed"
                      ? "burnt"
                      : "ochre"
                }
              >
                {summary.verification_status === "verified"
                  ? "Verified"
                  : summary.verification_status === "failed"
                    ? "Failed"
                    : "Needs Review"}
              </Badge>
              <span className="text-xs text-[#62665E]">{summary.event_type}</span>
            </div>

            <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.08] font-normal text-[#242722]">
              {summary.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-[#53574F]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#787C73]" />
                <span className="font-mono-num">{formatShortDate(summary.event_date)}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#787C73]" />
                <span className="font-mono-num">
                  {summary.start_time}–{summary.end_time}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#787C73]" />
                <span>
                  {summary.venue_name}
                  {summary.location && summary.location !== summary.venue_name
                    ? ` · ${summary.location}`
                    : ""}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#787C73]" />
                <span className="font-mono-num">
                  {summary.expected_attendees} expected
                  {summary.venue_capacity !== null ? ` / ${summary.venue_capacity} cap` : ""}
                </span>
              </span>
            </div>
          </div>

          <div className="text-left lg:text-right surface-card px-4 py-2.5 shrink-0">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#787C73]">
              Total Budget
            </span>
            <div className="font-mono-num text-2xl font-medium text-[#242722]">
              {formatINR(summary.allocated_budget)}
            </div>
          </div>
        </div>

        {/* Unified Workspace Tab Bar */}
        <nav
          aria-label="Event workspace tabs"
          className="flex items-center gap-1 sm:gap-2 pt-2 -mb-5 overflow-x-auto"
        >
          {(
            [
              ["overview", "Overview"],
              ["schedule", "Schedule"],
              ["digitalTwin", "Digital Twin"],
              ["tasks", `Tasks (${event.tasks.length})`],
              ["budget", `Budget (${event.budget_items.length})`],
              ["checklist", `Checklist (${event.checklist_items.length})`],
              ["mastermind", "Mastermind"],
            ] as const
          ).map(([tabKey, label]) => {
            const isActive = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`relative px-3 pb-3 pt-1.5 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "text-[#242722]"
                    : "text-[#787C73] hover:text-[#242722]"
                }`}
              >
                {label}
                <span
                  aria-hidden="true"
                  className={`absolute left-2 right-2 bottom-0 h-[2px] rounded-full transition-all duration-200 ${
                    isActive ? "bg-[#D76543] opacity-100" : "bg-transparent opacity-0"
                  }`}
                />
              </button>
            );
          })}
        </nav>
      </header>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div key="overview" className="animate-panel space-y-8">
          <section className="surface-card overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#DCD9D0]">
              <div className="p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                    Actual Spend
                  </span>
                  <span className="font-mono-num text-[11px] text-[#53574F]">
                    {budgetBurnPct}%
                  </span>
                </div>
                <div
                  className={`mt-2 font-mono-num text-[24px] leading-none font-medium ${
                    isActualOverrun ? "text-[#D76543]" : "text-[#242722]"
                  }`}
                >
                  <AnimatedNumber value={totalActual} formatter={formatINR} />
                </div>
                <div className="mt-2.5 h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isActualOverrun ? "bg-[#D76543]" : "bg-[#78816A]"
                    }`}
                    style={{ width: `${Math.min(budgetBurnPct, 100)}%` }}
                  />
                </div>
              </div>

              <div className="p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                    Tasks
                  </span>
                  <span className="font-mono-num text-[11px] text-[#53574F]">
                    {taskCompletionPct}%
                  </span>
                </div>
                <div className="mt-2 font-mono-num text-[24px] leading-none font-medium text-[#242722]">
                  {completedTasksCount}
                  <span className="text-sm text-[#787C73]">/{event.tasks.length}</span>
                </div>
                <div className="mt-2.5 h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#242722] rounded-full transition-all duration-500"
                    style={{ width: `${taskCompletionPct}%` }}
                  />
                </div>
              </div>

              <div className="p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                    Checklist
                  </span>
                  <span className="font-mono-num text-[11px] text-[#53574F]">
                    {checklistPct}%
                  </span>
                </div>
                <div className="mt-2 font-mono-num text-[24px] leading-none font-medium text-[#242722]">
                  {completedChecklist}
                  <span className="text-sm text-[#787C73]">
                    /{event.checklist_items.length}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#78816A] rounded-full transition-all duration-500"
                    style={{ width: `${checklistPct}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          <OverviewIntelligence event={event} />

          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 surface-card p-5 space-y-2.5">
              <h2 className="font-editorial text-[20px] font-medium text-[#242722]">
                Description
              </h2>
              <p className="text-[14px] leading-relaxed text-[#242722]">
                {event.description || "No description recorded for this event."}
              </p>
            </div>

            <div className="lg:col-span-5 surface-card p-5 space-y-4">
              <div className="space-y-1.5">
                <p className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-[#787C73]">
                  Special Requirements
                </p>
                <p className="text-[13px] text-[#53574F] leading-relaxed">
                  {event.special_requirements || "None specified."}
                </p>
              </div>
              <div className="border-t border-[#DCD9D0] pt-3 space-y-1.5">
                <p className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-[#787C73]">
                  Additional Notes
                </p>
                <p className="text-[13px] text-[#53574F] leading-relaxed">
                  {event.additional_notes || "No additional notes."}
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB: SCHEDULE / INTERACTIVE EVENT TIMELINE */}
      {activeTab === "schedule" && (
        <div key="schedule" className="animate-panel">
          <EventTimelineTab
            event={event}
            busy={busy}
            onUpdateTaskStatus={handleQuickTaskStatus}
          />
        </div>
      )}

      {/* TAB: 2D & 3D DIGITAL TWIN */}
      {activeTab === "digitalTwin" && (
        <div key={`twin-${summary.id}`} className="animate-panel">
          <VenueDigitalTwinTab
            event={event}
            onLayoutSaved={syncEvent}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* TAB 2: TASKS */}
      {activeTab === "tasks" && (
        <div key="tasks" className="animate-panel space-y-6">
          <form
            onSubmit={handleAddTask}
            className="surface-card p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-medium text-[#242722]">
                Add Task
              </h2>
              {taskError && <span className="text-xs text-[#D76543]">{taskError}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Confirm generator fuel delivery"
                  className={inputClass}
                />
              </div>
              <div className="lg:col-span-3">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Assignee
                </label>
                <input
                  type="text"
                  value={taskOwner}
                  onChange={(e) => setTaskOwner(e.target.value)}
                  placeholder="e.g., Rohan K."
                  className={inputClass}
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div className="lg:col-span-1">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Priority
                </label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value)}
                  className={inputClass}
                >
                  {TASK_PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2 flex gap-2">
                <select
                  value={taskStatus}
                  onChange={(e) => setTaskStatus(e.target.value)}
                  aria-label="Initial task status"
                  className={inputClass}
                >
                  {TASK_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="primary" size="md" disabled={busy}>
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </Button>
              </div>
            </div>
          </form>

          {event.tasks.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-[#ECE9E0] p-1 rounded-[8px] border border-[#DCD9D0] self-start">
                {(
                  [
                    ["all", "All"],
                    ["todo", "Todo"],
                    ["in_progress", "In Progress"],
                    ["completed", "Completed"],
                    ["blocked", "Blocked"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTaskStatusFilter(key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-all cursor-pointer ${
                      taskStatusFilter === key
                        ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                        : "text-[#53574F] hover:text-[#242722]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#787C73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={taskQuery}
                  onChange={(e) => setTaskQuery(e.target.value)}
                  placeholder="Search task or assignee..."
                  className="h-9 pl-8 pr-3 w-full sm:w-56 text-xs bg-[#FAF9F5] border border-[#DCD9D0] rounded-[7px] text-[#242722] placeholder:text-[#787C73] focus:outline-none focus:border-[#242722]"
                />
              </div>
            </div>
          )}

          {event.tasks.length === 0 ? (
            <EmptyState
              title="No tasks yet"
              description="Add a task above or generate a plan in Mastermind."
            />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              title="No matching tasks"
              description="Try clearing the task search or status filter."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setTaskQuery("");
                    setTaskStatusFilter("all");
                  }}
                >
                  Reset Filter
                </Button>
              }
            />
          ) : (
            <>
              {/* Mobile & Tablet Task Cards (< lg) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-3">
                {filteredTasks.map((task) => {
                  const normalizedStatus = normalizeTaskStatus(task.status);
                  const isEditing = editingTaskId === task.id;
                  return (
                    <div key={task.id} className="surface-card p-4 space-y-3">
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            aria-label="Edit task title"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className={inputClass}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              aria-label="Edit task assignee"
                              value={editOwner}
                              onChange={(e) => setEditOwner(e.target.value)}
                              className={inputClass}
                            />
                            <input
                              type="text"
                              aria-label="Edit task due date"
                              value={editDue}
                              onChange={(e) => setEditDue(e.target.value)}
                              className={`${inputClass} font-mono-num`}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label="Edit task priority"
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value)}
                              className={inputClass}
                            >
                              {TASK_PRIORITY_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Edit task status"
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value)}
                              className={inputClass}
                            >
                              {TASK_STATUS_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingTaskId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={busy}
                              onClick={() => handleSaveEditTask(task.id)}
                            >
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p
                                className={`font-medium text-sm ${
                                  normalizedStatus === "completed"
                                    ? "line-through text-[#787C73]"
                                    : "text-[#242722]"
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="text-xs text-[#787C73] mt-0.5">
                                {task.owner} · Due{" "}
                                <span className="font-mono-num">{task.due_at}</span>
                              </p>
                            </div>
                            <Badge
                              tone={
                                task.priority === "critical"
                                  ? "burnt"
                                  : task.priority === "high"
                                    ? "ochre"
                                    : "neutral"
                              }
                            >
                              {task.priority}
                            </Badge>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCD9D0]">
                            <select
                              value={normalizedStatus}
                              disabled={busy}
                              onChange={(e) =>
                                handleQuickTaskStatus(task.id, e.target.value)
                              }
                              className="bg-[#F4F2EC] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1.5 text-xs text-[#242722]"
                            >
                              {TASK_STATUS_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditTask(task)}
                                aria-label="Edit task"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => handleDeleteTask(task.id)}
                                aria-label="Delete task"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
                              </Button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Task Table (>= lg) */}
              <div className="hidden lg:block surface-card overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px] text-[13px]">
                  <thead>
                    <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/60 font-mono-num text-[11px] uppercase text-[#53574F]">
                      <th className="py-3 px-4 font-medium">Task</th>
                      <th className="py-3 px-4 font-medium">Assignee</th>
                      <th className="py-3 px-4 font-medium">Priority</th>
                      <th className="py-3 px-4 font-medium">Due Date</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCD9D0]">
                    {filteredTasks.map((task) => {
                      const isEditing = editingTaskId === task.id;
                      const normalizedStatus = normalizeTaskStatus(task.status);
                      return (
                        <tr
                          key={task.id}
                          className="hover:bg-[#ECE9E0]/30 transition-colors"
                        >
                          <td className="py-3 px-4">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className={inputClass}
                              />
                            ) : (
                              <span
                                className={`font-medium transition-colors ${
                                  normalizedStatus === "completed"
                                    ? "line-through text-[#787C73]"
                                    : "text-[#242722]"
                                }`}
                              >
                                {task.title}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editOwner}
                                onChange={(e) => setEditOwner(e.target.value)}
                                className={inputClass}
                              />
                            ) : (
                              <span className="text-[#53574F]">{task.owner}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {isEditing ? (
                              <select
                                value={editPriority}
                                onChange={(e) => setEditPriority(e.target.value)}
                                className={inputClass}
                              >
                                {TASK_PRIORITY_OPTIONS.map((o) => (
                                  <option key={o.value} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <Badge
                                tone={
                                  task.priority === "critical"
                                    ? "burnt"
                                    : task.priority === "high"
                                      ? "ochre"
                                      : "neutral"
                                }
                              >
                                {task.priority}
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-[#53574F]">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDue}
                                onChange={(e) => setEditDue(e.target.value)}
                                className={`${inputClass} font-mono-num`}
                              />
                            ) : (
                              task.due_at
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  statusToneMap[normalizedStatus] === "olive"
                                    ? "bg-[#78816A]"
                                    : statusToneMap[normalizedStatus] === "burnt"
                                      ? "bg-[#D76543]"
                                      : statusToneMap[normalizedStatus] === "ochre"
                                        ? "bg-[#A97126]"
                                        : "bg-[#787C73]"
                                }`}
                              />
                              <select
                                value={isEditing ? editStatus : normalizedStatus}
                                disabled={busy}
                                onChange={(e) => {
                                  if (isEditing) {
                                    setEditStatus(e.target.value);
                                  } else {
                                    handleQuickTaskStatus(task.id, e.target.value);
                                  }
                                }}
                                aria-label={`Status for ${task.title}`}
                                className="bg-[#F4F2EC] border border-[#DCD9D0] rounded-[6px] px-2 py-1 text-xs text-[#242722] cursor-pointer focus:outline-none focus:border-[#242722]"
                              >
                                {TASK_STATUS_OPTIONS.map((o) => (
                                  <option key={o.value} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              {isEditing ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={busy}
                                    onClick={() => handleSaveEditTask(task.id)}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setEditingTaskId(null)}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => startEditTask(task)}
                                    aria-label="Edit task"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => handleDeleteTask(task.id)}
                                    aria-label="Delete task"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: BUDGET */}
      {activeTab === "budget" && (
        <div key="budget" className="animate-panel space-y-6">
          {(isActualOverrun || isPlannedOverrun) && (
            <div
              role="alert"
              className="border border-[#D76543] bg-[#F7E8E3] rounded-[9px] px-4 py-3 flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[#D76543] shrink-0" />
              <div className="text-[13px] text-[#242722]">
                {isActualOverrun
                  ? `Actual spend exceeds budget by ${formatINR(totalActual - summary.allocated_budget)}.`
                  : `Planned expenses exceed budget by ${formatINR(totalPlanned - summary.allocated_budget)}.`}
              </div>
            </div>
          )}

          {/* Budget Totals + Visual Burn Strip */}
          <div className="surface-card overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#DCD9D0]">
              <div className="p-4 sm:p-5">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                  Total Budget
                </span>
                <div className="mt-1.5 font-mono-num text-2xl font-medium text-[#242722]">
                  <AnimatedNumber value={summary.allocated_budget} formatter={formatINR} />
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                    Actual Spend
                  </span>
                  <span className="font-mono-num text-xs text-[#53574F]">
                    {budgetBurnPct}%
                  </span>
                </div>
                <div
                  className={`mt-1.5 font-mono-num text-2xl font-medium ${
                    isActualOverrun ? "text-[#D76543]" : "text-[#242722]"
                  }`}
                >
                  <AnimatedNumber value={totalActual} formatter={formatINR} />
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.08em] text-[#787C73]">
                  Remaining
                </span>
                <div
                  className={`mt-1.5 font-mono-num text-2xl font-medium ${
                    remainingBudget < 0 ? "text-[#D76543]" : "text-[#565E4A]"
                  }`}
                >
                  <AnimatedNumber value={remainingBudget} formatter={formatINR} />
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-[#DCD9D0] bg-[#ECE9E0]/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[#53574F]">
                <span>Budget Utilization</span>
                <span>
                  Planned: {formatINR(totalPlanned)} · Actual: {formatINR(totalActual)}
                </span>
              </div>
              <div className="h-2 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isActualOverrun ? "bg-[#D76543]" : "bg-[#78816A]"
                  }`}
                  style={{ width: `${Math.min(budgetBurnPct, 100)}%` }}
                />
              </div>
            </div>
          </div>

          <BudgetCharts
            items={event.budget_items}
            allocatedBudget={summary.allocated_budget}
          />

          {/* Add Expense Form */}
          <form
            onSubmit={handleAddBudgetItem}
            className="surface-card p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-medium text-[#242722]">
                Add Expense
              </h2>
              {budgetError && <span className="text-xs text-[#D76543]">{budgetError}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Category
                </label>
                <input
                  type="text"
                  value={budgetCategory}
                  onChange={(e) => setBudgetCategory(e.target.value)}
                  placeholder="e.g., Stage & Audio"
                  className={inputClass}
                />
              </div>
              <div className="lg:col-span-4">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={budgetDescription}
                  onChange={(e) => setBudgetDescription(e.target.value)}
                  placeholder="e.g., Line array rental deposit"
                  className={inputClass}
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Planned (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={budgetPlanned}
                  onChange={(e) => setBudgetPlanned(e.target.value)}
                  placeholder="25000"
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-[#53574F] mb-1">
                  Actual (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={budgetActual}
                  onChange={(e) => setBudgetActual(e.target.value)}
                  placeholder="24500"
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div className="lg:col-span-1">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={busy}
                  className="w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </Button>
              </div>
            </div>
          </form>

          {event.budget_items.length === 0 ? (
            <EmptyState
              title="No expense entries recorded"
              description="Add planned and actual expenses above to track spend against the event budget."
            />
          ) : (
            <>
              {/* Mobile & Tablet Budget Cards (< lg) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-3">
                {event.budget_items.map((item) => {
                  const over = item.actual_amount > item.planned_amount;
                  const ratio =
                    item.planned_amount > 0
                      ? Math.round((item.actual_amount / item.planned_amount) * 100)
                      : item.actual_amount > 0
                        ? 100
                        : 0;
                  return (
                    <div key={item.id} className="surface-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-sm text-[#242722]">
                            {item.category}
                          </div>
                          <div className="text-xs text-[#62665E] mt-0.5">
                            {item.notes || item.vendor}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => handleDeleteBudgetItem(item.id)}
                          aria-label="Delete expense"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#DCD9D0] text-xs font-mono-num">
                        <div>
                          <span className="text-[#62665E] block font-sans">Planned</span>
                          <span className="text-[#242722]">
                            {formatINR(item.planned_amount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#62665E] block font-sans">Actual</span>
                          <span className={over ? "text-[#B5492B] font-medium" : "text-[#242722]"}>
                            {formatINR(item.actual_amount)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 bg-[#ECE9E0] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              over ? "bg-[#D76543]" : "bg-[#78816A]"
                            }`}
                            style={{ width: `${Math.min(ratio, 100)}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[11px] text-[#53574F]">
                          {ratio}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Budget Ledger Table (>= lg) */}
              <div className="hidden lg:block surface-card overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px] text-[13px]">
                <thead>
                  <tr className="border-b border-[#DCD9D0] bg-[#ECE9E0]/60 font-mono-num text-[11px] uppercase text-[#53574F]">
                    <th className="py-3 px-4 font-medium">Category &amp; Description</th>
                    <th className="py-3 px-4 font-medium text-right">Planned</th>
                    <th className="py-3 px-4 font-medium text-right">Actual</th>
                    <th className="py-3 px-4 font-medium">Utilization</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCD9D0]">
                  {event.budget_items.map((item) => {
                    const over = item.actual_amount > item.planned_amount;
                    const ratio =
                      item.planned_amount > 0
                        ? Math.round((item.actual_amount / item.planned_amount) * 100)
                        : item.actual_amount > 0
                          ? 100
                          : 0;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#ECE9E0]/30 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#242722]">{item.category}</div>
                          <div className="text-xs text-[#787C73]">
                            {item.notes || item.vendor}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-[#53574F]">
                          {formatINR(item.planned_amount)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono-num font-medium ${
                            over ? "text-[#D76543]" : "text-[#242722]"
                          }`}
                        >
                          {formatINR(item.actual_amount)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 bg-[#ECE9E0] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  over ? "bg-[#D76543]" : "bg-[#78816A]"
                                }`}
                                style={{ width: `${Math.min(ratio, 100)}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-[11px] text-[#53574F]">
                              {ratio}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => handleDeleteBudgetItem(item.id)}
                            aria-label="Delete expense"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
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
        </div>
      )}

      {/* TAB 4: CHECKLIST */}
      {activeTab === "checklist" && (
        <div key="checklist" className="animate-panel space-y-6 max-w-3xl">
          <form
            onSubmit={handleAddChecklistItem}
            className="surface-card p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-medium text-[#242722]">
                Production Checklist
              </h2>
              <span className="font-mono-num text-xs text-[#53574F]">
                {completedChecklist} / {event.checklist_items.length} completed ({checklistPct}%)
              </span>
            </div>

            {event.checklist_items.length > 0 && (
              <div className="h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#78816A] rounded-full transition-all duration-500"
                  style={{ width: `${checklistPct}%` }}
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={checklistTitle}
                onChange={(e) => setChecklistTitle(e.target.value)}
                placeholder="e.g., Fire extinguisher placement verified at backstage"
                className={inputClass}
              />
              <Button type="submit" variant="primary" size="md" disabled={busy}>
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </Button>
            </div>
            {checklistError && <p className="text-xs text-[#D76543]">{checklistError}</p>}
          </form>

          {event.checklist_items.length === 0 ? (
            <EmptyState
              title="Checklist is empty"
              description="Add operational readiness checks above and mark them complete as you verify them."
            />
          ) : (
            <div className="surface-card divide-y divide-[#DCD9D0] overflow-hidden">
              {event.checklist_items.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    item.is_completed ? "bg-[#F4F2EC]/60" : "hover:bg-[#ECE9E0]/30"
                  }`}
                >
                  <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={item.is_completed}
                      disabled={busy}
                      onChange={() => handleToggleChecklist(item.id, item.is_completed)}
                      className="sr-only peer"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-[5px] border flex items-center justify-center shrink-0 transition-all peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#242722] ${
                        item.is_completed
                          ? "bg-[#242722] border-[#242722] text-[#FAF9F5]"
                          : "bg-[#FAF9F5] border-[#C9C5BA] hover:border-[#242722]"
                      }`}
                    >
                      {item.is_completed && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-[13px] transition-all ${
                        item.is_completed
                          ? "line-through text-[#62665E]"
                          : "text-[#242722] font-medium"
                      }`}
                    >
                      {item.title}
                    </span>
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => handleDeleteChecklist(item.id)}
                    aria-label="Delete checklist item"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: MASTERMIND AI */}
      {activeTab === "mastermind" && (
        <div key="mastermind" className="animate-panel">
          <MastermindPanel
            eventId={summary.id}
            allocatedBudget={summary.allocated_budget}
            onPlanApproved={syncEvent}
            onNotify={onNotify}
          />
        </div>
      )}
    </div>
  );
}
