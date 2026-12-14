export interface SystemStatus {
  demo_mode: boolean;
  provider_label: string;
  database_engine: string;
  active_phase: string;
}

export interface DashboardMetrics {
  active_events: number;
  total_allocated_budget: number;
  actual_expenditure: number;
  budget_utilization_pct: number;
  pending_tasks: number;
  completed_tasks: number;
  critical_risks: number;
  warning_risks: number;
  verified_events: number;
}

export interface AttentionItem {
  id: number;
  event_id: number;
  event_code: string;
  event_name: string;
  rule_code: string;
  title: string;
  severity: "critical" | "warning" | "info" | string;
  status: "failed" | "warning" | "passed" | string;
  source: string;
  explanation: string;
  suggested_correction: string;
  acknowledged: boolean;
  impact?: number;
  probability?: number;
  risk_category?: string;
}

export type VenueElementType =
  | "stage"
  | "seating"
  | "entrance"
  | "exit"
  | "catering"
  | "equipment";

export interface VenueElement {
  id: string;
  type: VenueElementType;
  label: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  seats?: number;
}

export interface VenueLayout {
  width_meters: number;
  depth_meters: number;
  elements: VenueElement[];
  saved_at: string | null;
}

export interface WeatherContingencyAction {
  id: string;
  label: string;
  owner: string;
  completed: boolean;
}

export interface WeatherContingency {
  is_local_sample: boolean;
  is_outdoor: boolean;
  forecast_summary: string;
  temperature_c: number;
  rain_probability_pct: number;
  wind_kph: number;
  risk_level: "low" | "medium" | "high";
  trigger_threshold: string;
  fallback_venue: string;
  contingency_plan: string;
  actions: WeatherContingencyAction[];
}

export interface EventSummary {
  id: number;
  code: string;
  name: string;
  event_type: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  location: string;
  allocated_budget: number;
  actual_expenditure: number;
  expected_attendees: number;
  venue_capacity: number | null;
  status: string;
  verification_status: "verified" | "failed" | "needs_review" | string;
  pending_tasks: number;
  completed_tasks: number;
  critical_risks: number;
  is_demo_seed: boolean;
  created_at: string;
  updated_at: string;
}

export interface MilestoneSummary {
  id: number;
  event_id: number;
  event_code: string;
  event_name: string;
  title: string;
  due_date: string;
  time_label: string;
  owner_role: string;
  status: "upcoming" | "on_track" | "at_risk" | "blocked" | string;
}

export interface AgentActivityItem {
  id: number;
  event_id: number;
  event_code: string;
  event_name?: string;
  agent_name: string;
  action_summary: string;
  detail: string;
  created_at: string;
}

export interface DashboardResponse {
  system: SystemStatus;
  metrics: DashboardMetrics;
  attention_queue: AttentionItem[];
  events: EventSummary[];
  upcoming_milestones: MilestoneSummary[];
  recent_agent_activity: AgentActivityItem[];
}

export interface TaskItem {
  id: number;
  title: string;
  owner: string;
  category: string;
  due_at: string;
  status: string;
  priority: string;
  dependency_label: string | null;
}

export interface BudgetItem {
  id: number;
  category: string;
  planned_amount: number;
  actual_amount: number;
  vendor: string;
  notes: string;
}

export interface ChecklistItem {
  id: number;
  title: string;
  is_completed: boolean;
}

export interface EventDetail {
  summary: EventSummary;
  description: string;
  special_requirements: string;
  additional_notes: string;
  tasks: TaskItem[];
  budget_items: BudgetItem[];
  milestones: MilestoneSummary[];
  checks: AttentionItem[];
  agent_activity: AgentActivityItem[];
  checklist_items: ChecklistItem[];
  venue_layout: VenueLayout;
  weather_contingency: WeatherContingency;
}

export interface TaskPayload {
  title: string;
  owner: string;
  due_at: string;
  status: string;
  priority: string;
}

export interface BudgetItemPayload {
  category: string;
  description: string;
  planned_amount: number;
  actual_amount: number;
}

export interface MastermindTaskProposal {
  title: string;
  description: string;
  priority: string;
  deadline: string;
  owner_role: string;
}

export interface MastermindBudgetProposal {
  category: string;
  description: string;
  planned_amount: number;
}

export interface MastermindTimelineProposal {
  phase_label: string;
  timeframe: string;
  milestone: string;
}

export interface MastermindRiskProposal {
  title: string;
  severity: string;
  mitigation: string;
}

export interface MastermindPlanData {
  event_strategy: string;
  tasks: MastermindTaskProposal[];
  budget_allocations: MastermindBudgetProposal[];
  preparation_timeline: MastermindTimelineProposal[];
  potential_risks: MastermindRiskProposal[];
}

export interface ProposedPlan {
  id: number;
  event_id: number;
  status: "pending" | "approved" | string;
  source: "gemini" | "demo" | string;
  model_name: string;
  is_demo: boolean;
  plan: MastermindPlanData;
  created_at: string;
  approved_at: string | null;
}

export interface MastermindApprovalResponse {
  plan: ProposedPlan;
  tasks_added: number;
  budget_items_added: number;
}

export interface VerificationRunResponse {
  event_id: number;
  verification_status: "verified" | "failed" | "needs_review" | string;
  passed_count: number;
  failed_count: number;
  warning_count: number;
  ai_review_ran: boolean;
  checks: AttentionItem[];
}

export interface ChangeSimulatePayload {
  scenario_name?: string;
  new_allocated_budget?: number;
  new_expected_attendees?: number;
  budget_item_id?: number;
  cost_delta: number;
  target_category: string;
  reason: string;
  duration_hours?: number;
  alt_venue_name?: string;
  alt_venue_capacity?: number | null;
  venue_cost_delta?: number;
}

export interface AffectedCategory {
  category: string;
  before_planned: number;
  after_planned: number;
  delta: number;
  note: string;
}

export interface ChangeImpactData {
  scenario_name: string;
  before_budget: number;
  after_budget: number;
  before_planned_total: number;
  after_planned_total: number;
  before_actual_total: number;
  before_remaining: number;
  after_remaining: number;
  before_attendees: number;
  after_attendees: number;
  before_duration_hours: number;
  after_duration_hours: number;
  duration_cost_delta: number;
  before_venue_name: string;
  after_venue_name: string;
  venue_capacity: number | null;
  after_venue_capacity: number | null;
  venue_cost_delta: number;
  budget_item_id: number | null;
  target_category: string;
  cost_delta: number;
  reason: string;
  impact_summary: string;
  affected_categories: AffectedCategory[];
  rebalancing_suggestions: string[];
  affected_tasks: string[];
  risk_findings: string[];
  projected_verification_status: string;
}

export interface ChangeProposal {
  id: number;
  event_id: number;
  status: "pending" | "approved" | string;
  data: ChangeImpactData;
  created_at: string;
  approved_at: string | null;
}

export interface EventCreatePayload {
  name: string;
  event_type: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  location: string;
  expected_attendees: number;
  venue_capacity: number | null;
  allocated_budget: number;
  special_requirements: string;
  additional_notes: string;
}
