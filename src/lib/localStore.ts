import type {
  AffectedCategory,
  AgentActivityItem,
  AttentionItem,
  BudgetItem,
  BudgetItemPayload,
  ChangeImpactData,
  ChangeProposal,
  ChangeSimulatePayload,
  ChecklistItem,
  DashboardMetrics,
  DashboardResponse,
  EventCreatePayload,
  EventDetail,
  EventSummary,
  MastermindApprovalResponse,
  MastermindPlanData,
  MilestoneSummary,
  ProposedPlan,
  SystemStatus,
  TaskItem,
  TaskPayload,
  VenueElement,
  VenueLayout,
  VerificationRunResponse,
  WeatherContingency,
} from "../types/operations";

const STORAGE_KEY = "agent_trio_local_store_v2";
const LEGACY_STORAGE_KEY = "agent_trio_local_store_v1";

interface StoredEvent {
  id: number;
  code: string;
  name: string;
  event_type: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  location: string;
  allocated_budget: number;
  expected_attendees: number;
  venue_capacity: number | null;
  status: string;
  verification_status: "verified" | "failed" | "needs_review" | string;
  special_requirements: string;
  additional_notes: string;
  is_demo_seed: boolean;
  created_at: string;
  updated_at: string;
  tasks: TaskItem[];
  budget_items: BudgetItem[];
  milestones: MilestoneSummary[];
  checks: AttentionItem[];
  checklist_items: ChecklistItem[];
  venue_layout?: VenueLayout;
  weather_contingency?: WeatherContingency;
}

interface LocalStoreState {
  nextId: number;
  events: StoredEvent[];
  activities: AgentActivityItem[];
  plans: ProposedPlan[];
  changeProposals: ChangeProposal[];
}

export function computeDurationHours(startTime: string, endTime: string): number {
  const parse = (val: string) => {
    const [h, m] = val.split(":").map((n) => Number(n));
    if (!Number.isFinite(h)) return 0;
    return h + (Number.isFinite(m) ? m / 60 : 0);
  };
  const diff = parse(endTime) - parse(startTime);
  if (diff <= 0) return Math.max(1, Math.round((diff + 24) * 10) / 10);
  return Math.max(1, Math.round(diff * 10) / 10);
}

function addHoursToTime(startTime: string, hours: number): string {
  const [h, m] = startTime.split(":").map((n) => Number(n));
  const baseMins = (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
  const totalMins = Math.round(baseMins + hours * 60) % (24 * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const mm = String(totalMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function enrichCheckWithMatrix(check: AttentionItem): AttentionItem {
  if (check.impact && check.probability && check.risk_category) {
    return check;
  }
  const code = check.rule_code || "";
  if (code === "CAP-001") {
    return {
      ...check,
      impact: check.status === "failed" ? 5 : 2,
      probability: check.status === "failed" ? 4 : 1,
      risk_category: "Crowd & Capacity",
    };
  }
  if (code === "BUD-001") {
    return {
      ...check,
      impact: check.status === "failed" ? 4 : 2,
      probability: check.status === "failed" ? 5 : 1,
      risk_category: "Financial",
    };
  }
  if (code === "BUD-002") {
    return {
      ...check,
      impact: 3,
      probability: 4,
      risk_category: "Financial",
    };
  }
  if (code === "TSK-001") {
    return {
      ...check,
      impact: check.status === "passed" ? 2 : 3,
      probability: check.status === "passed" ? 1 : 3,
      risk_category: "Schedule",
    };
  }
  if (code === "CHK-001") {
    return {
      ...check,
      impact: check.status === "passed" ? 1 : 2,
      probability: check.status === "passed" ? 1 : 3,
      risk_category: "Safety & Readiness",
    };
  }
  if (code === "WTH-001") {
    return {
      ...check,
      impact: 4,
      probability: 3,
      risk_category: "Weather",
    };
  }
  const isCritical = check.severity === "critical" || check.status === "failed";
  const isWarning = check.severity === "warning" || check.status === "warning";
  return {
    ...check,
    impact: isCritical ? 4 : isWarning ? 3 : 2,
    probability: isCritical ? 4 : isWarning ? 3 : 1,
    risk_category: "Operations",
  };
}

function buildDefaultVenueLayout(ev: Pick<StoredEvent, "id" | "venue_name" | "expected_attendees" | "venue_capacity">): VenueLayout {
  const isOutdoor = /open|amphitheatre|lawn|ground|garden/i.test(ev.venue_name);
  const cap = ev.venue_capacity ?? Math.max(ev.expected_attendees, 250);

  if (ev.id === 1 || isOutdoor) {
    const elements: VenueElement[] = [
      { id: "el-stage-1", type: "stage", label: "Main Stage", x: 11, y: 1.5, width: 14, depth: 5.5, height: 2.8, rotation: 0 },
      { id: "el-seat-a", type: "seating", label: "Seating Block A", x: 5.5, y: 9, width: 11, depth: 9.5, height: 0.9, rotation: 0, seats: 340 },
      { id: "el-seat-b", type: "seating", label: "Seating Block B", x: 19.5, y: 9, width: 11, depth: 9.5, height: 0.9, rotation: 0, seats: 340 },
      { id: "el-av-1", type: "equipment", label: "FOH Sound & Light", x: 15, y: 20, width: 6, depth: 3, height: 1.8, rotation: 0 },
      { id: "el-cat-1", type: "catering", label: "Food & Beverage Stalls", x: 1.5, y: 12, width: 3.5, depth: 8, height: 2.2, rotation: 0 },
      { id: "el-ent-1", type: "entrance", label: "Main Entry Gate", x: 14.5, y: 24.5, width: 7, depth: 1.5, height: 2.6, rotation: 0 },
      { id: "el-exit-l", type: "exit", label: "Emergency Exit West", x: 0.5, y: 14.5, width: 1.5, depth: 3, height: 2.4, rotation: 0 },
      { id: "el-exit-r", type: "exit", label: "Emergency Exit East", x: 34, y: 11, width: 1.5, depth: 3.5, height: 2.4, rotation: 0 },
    ];
    return {
      width_meters: 36,
      depth_meters: 26,
      elements,
      saved_at: hoursAgoIso(4),
    };
  }

  const blockSeats = Math.round(cap * 0.45);
  const elements: VenueElement[] = [
    { id: "el-stage-1", type: "stage", label: "Presentation Stage", x: 8, y: 1.5, width: 12, depth: 4, height: 2.2, rotation: 0 },
    { id: "el-seat-a", type: "seating", label: "Zone A Seating", x: 4, y: 7.5, width: 9, depth: 8, height: 0.9, rotation: 0, seats: blockSeats },
    { id: "el-seat-b", type: "seating", label: "Zone B Seating", x: 15, y: 7.5, width: 9, depth: 8, height: 0.9, rotation: 0, seats: cap - blockSeats },
    { id: "el-av-1", type: "equipment", label: "AV Control Desk", x: 11.5, y: 16.5, width: 5, depth: 2.5, height: 1.5, rotation: 0 },
    { id: "el-cat-1", type: "catering", label: "Refreshment Bay", x: 24.5, y: 6.5, width: 2.5, depth: 7, height: 1.6, rotation: 0 },
    { id: "el-ent-1", type: "entrance", label: "Main Entrance", x: 11, y: 20.5, width: 6, depth: 1.5, height: 2.4, rotation: 0 },
    { id: "el-exit-l", type: "exit", label: "Emergency Exit North", x: 0.5, y: 7, width: 1.5, depth: 3, height: 2.4, rotation: 0 },
    { id: "el-exit-r", type: "exit", label: "Emergency Exit South", x: 26, y: 16, width: 1.5, depth: 3, height: 2.4, rotation: 0 },
  ];
  return {
    width_meters: 28,
    depth_meters: 22,
    elements,
    saved_at: hoursAgoIso(12),
  };
}

function buildDefaultWeatherContingency(ev: Pick<StoredEvent, "venue_name" | "event_type">): WeatherContingency {
  const isOutdoor = /open|amphitheatre|lawn|ground|garden/i.test(ev.venue_name);
  if (isOutdoor) {
    return {
      is_local_sample: true,
      is_outdoor: true,
      forecast_summary: "Warm evening with scattered shower potential after 19:30",
      temperature_c: 29,
      rain_probability_pct: 58,
      wind_kph: 22,
      risk_level: "high",
      trigger_threshold: "Activate indoor move if rain probability exceeds 65% or gusts exceed 35 km/h by T-4h",
      fallback_venue: "Main Indoor Auditorium + Covered Foyer (Academic Block A)",
      contingency_plan: "Deploy waterproof truss tarps over FOH console and stage deck; keep Indoor Auditorium on soft hold until 13:00 show day.",
      actions: [
        { id: "wa-1", label: "Confirm waterproof canopy covers for FOH mixer & amps", owner: "Technical Lead", completed: true },
        { id: "wa-2", label: "Hold Indoor Auditorium as weather backup through 14:00", owner: "Venue Lead", completed: false },
        { id: "wa-3", label: "Prepare SMS & campus broadcast notice for venue shift", owner: "Comms Desk", completed: false },
      ],
    };
  }
  return {
    is_local_sample: true,
    is_outdoor: false,
    forecast_summary: "Partly cloudy skies with mild breeze; indoor venue shielded",
    temperature_c: 26,
    rain_probability_pct: 18,
    wind_kph: 11,
    risk_level: "low",
    trigger_threshold: "Deploy covered entry umbrellas & non-slip mats if rain starts during peak arrival",
    fallback_venue: "Primary indoor facility (no relocation required)",
    contingency_plan: "Keep load-in dock canopy ready for AV unloading and place absorbent entrance runners at lobby doors.",
    actions: [
      { id: "wa-1", label: "Inspect lobby drainage & entry non-slip floor runners", owner: "Facility Ops", completed: true },
      { id: "wa-2", label: "Stage covered load-in dock window for equipment trucks", owner: "Logistics Lead", completed: true },
    ],
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function daysFromNowDate(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 3600 * 1000);
  return dt.toISOString().slice(0, 10);
}

function createSeedState(): LocalStoreState {
  const created = hoursAgoIso(72);
  const updated = hoursAgoIso(2);

  const festDate = daysFromNowDate(6);
  const hackDate = daysFromNowDate(12);
  const sympDate = daysFromNowDate(19);

  const events: StoredEvent[] = [
    {
      id: 1,
      code: "FEST-201",
      name: "Aarohan Annual Cultural Night",
      event_type: "College Fest Mainstage",
      description:
        "Flagship evening mainstage showcase featuring live student bands, choreographed dance sets, headline guest performance, and campus food stalls.",
      event_date: festDate,
      start_time: "17:30",
      end_time: "22:30",
      venue_name: "Open-Air Amphitheatre",
      location: "North Campus Lawn",
      allocated_budget: 180000,
      expected_attendees: 850,
      venue_capacity: 750,
      status: "active",
      verification_status: "failed",
      special_requirements:
        "3-phase 62kVA generator backup, perimeter crowd barricades, dedicated ambulance standby, and noise curfew sign-off by 22:30.",
      additional_notes:
        "Soundcheck window opens at 14:00. Coordinate lighting rig truss inspection with estate engineering.",
      is_demo_seed: true,
      created_at: created,
      updated_at: updated,
      tasks: [
        {
          id: 101,
          title: "Confirm 62kVA backup generator delivery & cabling",
          owner: "Rohan Kulkarni",
          category: "Power & Staging",
          due_at: daysFromNowDate(3),
          status: "in_progress",
          priority: "critical",
          dependency_label: "Stage truss clearance",
        },
        {
          id: 102,
          title: "Finalize entry gate barricading and wrist-band flow",
          owner: "Meera Nair",
          category: "Crowd Safety",
          due_at: daysFromNowDate(4),
          status: "blocked",
          priority: "critical",
          dependency_label: "Capacity sign-off",
        },
        {
          id: 103,
          title: "Lock backstage hospitality & green room catering",
          owner: "Arjun Verma",
          category: "Hospitality",
          due_at: daysFromNowDate(4),
          status: "completed",
          priority: "medium",
          dependency_label: null,
        },
        {
          id: 104,
          title: "Confirm soundcheck slots with all 6 performing acts",
          owner: "Ananya Deshmukh",
          category: "Programming",
          due_at: daysFromNowDate(5),
          status: "todo",
          priority: "high",
          dependency_label: null,
        },
      ],
      budget_items: [
        {
          id: 201,
          category: "Stage, Truss & Lighting",
          planned_amount: 72000,
          actual_amount: 78500,
          vendor: "Apex Live Production",
          notes: "Added weather-sealed stage canopy and extra LED wash bars",
        },
        {
          id: 202,
          category: "Line-Array Sound & Backline",
          planned_amount: 48000,
          actual_amount: 46500,
          vendor: "Resonance Audio Works",
          notes: "Includes FOH console and stage monitor wedges",
        },
        {
          id: 203,
          category: "Security, Barricades & Medical",
          planned_amount: 32000,
          actual_amount: 34200,
          vendor: "Campus Safety & Guard Services",
          notes: "18 stewards, metal detectors, ambulance standby",
        },
        {
          id: 204,
          category: "Artist Hospitality & Permits",
          planned_amount: 28000,
          actual_amount: 26400,
          vendor: "Student Affairs Desk",
          notes: "Green room meals, transfers, and municipal sound permit",
        },
      ],
      milestones: [
        {
          id: 301,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          title: "Crowd capacity & emergency egress sign-off",
          due_date: daysFromNowDate(3),
          time_label: "16:00",
          owner_role: "Safety Lead",
          status: "blocked",
        },
        {
          id: 302,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          title: "Stage truss load test & generator sync",
          due_date: daysFromNowDate(5),
          time_label: "11:00",
          owner_role: "Technical Director",
          status: "at_risk",
        },
      ],
      checks: [
        {
          id: 401,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          rule_code: "CAP-001",
          title: "Attendance exceeds venue capacity by 100.",
          severity: "critical",
          status: "failed",
          source: "deterministic",
          explanation: "850 expected guests for a 750-capacity venue (Open-Air Amphitheatre).",
          suggested_correction: "Cap registrations at 750 or open an approved overflow area.",
          acknowledged: false,
        },
        {
          id: 402,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          rule_code: "BUD-001",
          title: "Actual spend exceeds budget by ₹5,600.",
          severity: "critical",
          status: "failed",
          source: "deterministic",
          explanation: "Recorded spend is ₹1,85,600 against a ₹1,80,000 budget.",
          suggested_correction: "Trim Stage & Lighting extras or raise the budget in Change Impact.",
          acknowledged: false,
        },
        {
          id: 403,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          rule_code: "TSK-001",
          title: "1 critical task is blocked.",
          severity: "warning",
          status: "warning",
          source: "deterministic",
          explanation: "\"Finalize entry gate barricading and wrist-band flow\" is blocked.",
          suggested_correction: "Confirm venue capacity to unlock the barricading layout.",
          acknowledged: false,
          impact: 3,
          probability: 4,
          risk_category: "Schedule",
        },
        {
          id: 410,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          rule_code: "WTH-001",
          title: "Evening shower exposure on open-air stage.",
          severity: "warning",
          status: "warning",
          source: "deterministic",
          explanation: "Sample local forecast indicates 58% shower chance after 19:30 at Open-Air Amphitheatre.",
          suggested_correction: "Keep waterproof stage tarps staged and hold Main Auditorium until 14:00.",
          acknowledged: false,
          impact: 4,
          probability: 3,
          risk_category: "Weather",
        },
        {
          id: 411,
          event_id: 1,
          event_code: "FEST-201",
          event_name: "Aarohan Annual Cultural Night",
          rule_code: "CHK-001",
          title: "2 safety checklist items pending.",
          severity: "info",
          status: "warning",
          source: "deterministic",
          explanation: "Ambulance parking confirmation and backup generator dry run are pending.",
          suggested_correction: "Complete remaining items before load-in.",
          acknowledged: false,
          impact: 2,
          probability: 2,
          risk_category: "Safety & Readiness",
        },
      ],
      checklist_items: [
        { id: 501, title: "Municipal sound permit approved until 22:30", is_completed: true },
        { id: 502, title: "Fire extinguishers positioned at stage left & FOH", is_completed: true },
        { id: 503, title: "Emergency ambulance parked at Gate 2", is_completed: false },
        { id: 504, title: "Backup generator dry run completed", is_completed: false },
      ],
    },
    {
      id: 2,
      code: "HACK-104",
      name: "CodeSprint 24-Hour Hackathon",
      event_type: "24-Hour Hackathon",
      description:
        "Overnight collegiate build sprint for 55 teams with mentor clinics, midnight catering, hardware lending desk, and demo-day judging panels.",
      event_date: hackDate,
      start_time: "09:00",
      end_time: "21:00",
      venue_name: "Innovation Lab Complex",
      location: "Academic Block C, Floors 1–2",
      allocated_budget: 92000,
      expected_attendees: 220,
      venue_capacity: 280,
      status: "active",
      verification_status: "needs_review",
      special_requirements:
        "Redundant campus Wi-Fi access points, overnight hostel gate passes, power strips for 55 tables, and 24-hour security guard rotation.",
      additional_notes:
        "Judging rubric must be shared with external mentors 48 hours before kickoff.",
      is_demo_seed: true,
      created_at: created,
      updated_at: updated,
      tasks: [
        {
          id: 105,
          title: "Provision high-density Wi-Fi VLAN & backup hotspot",
          owner: "Siddharth Rao",
          category: "Infrastructure",
          due_at: daysFromNowDate(8),
          status: "completed",
          priority: "critical",
          dependency_label: null,
        },
        {
          id: 106,
          title: "Confirm overnight catering menu (dinner + midnight snacks)",
          owner: "Kavya Menon",
          category: "Catering",
          due_at: daysFromNowDate(9),
          status: "in_progress",
          priority: "high",
          dependency_label: null,
        },
        {
          id: 107,
          title: "Assign judging panel coordinators for Demo Day",
          owner: "Unassigned",
          category: "Judging",
          due_at: daysFromNowDate(10),
          status: "todo",
          priority: "medium",
          dependency_label: null,
        },
        {
          id: 108,
          title: "Prepare sponsor swag kits and team table numbering",
          owner: "Devika Shah",
          category: "Logistics",
          due_at: daysFromNowDate(10),
          status: "todo",
          priority: "low",
          dependency_label: null,
        },
      ],
      budget_items: [
        {
          id: 205,
          category: "Meals & Midnight Catering",
          planned_amount: 44000,
          actual_amount: 39500,
          vendor: "Campus Dining Cooperative",
          notes: "4 meals + coffee station for 220 participants and mentors",
        },
        {
          id: 206,
          category: "Prizes, Trophies & Certificates",
          planned_amount: 25000,
          actual_amount: 20000,
          vendor: "Tech Society Treasury",
          notes: "Top 3 track awards and best hardware hack",
        },
        {
          id: 207,
          category: "Power Strips, Signage & Lanyards",
          planned_amount: 16000,
          actual_amount: 12400,
          vendor: "PrintCraft Studio",
          notes: "Table markers, badges, and surge-protected extension reels",
        },
      ],
      milestones: [
        {
          id: 303,
          event_id: 2,
          event_code: "HACK-104",
          event_name: "CodeSprint 24-Hour Hackathon",
          title: "Wi-Fi stress test & table power layout check",
          due_date: daysFromNowDate(9),
          time_label: "14:00",
          owner_role: "IT Coordinator",
          status: "on_track",
        },
        {
          id: 304,
          event_id: 2,
          event_code: "HACK-104",
          event_name: "CodeSprint 24-Hour Hackathon",
          title: "Final mentor roster & judging rubric lock",
          due_date: daysFromNowDate(10),
          time_label: "18:00",
          owner_role: "Program Lead",
          status: "at_risk",
        },
      ],
      checks: [
        {
          id: 404,
          event_id: 2,
          event_code: "HACK-104",
          event_name: "CodeSprint 24-Hour Hackathon",
          rule_code: "CAP-001",
          title: "Attendance within venue capacity.",
          severity: "info",
          status: "passed",
          source: "deterministic",
          explanation: "220 expected guests for a 280-capacity venue.",
          suggested_correction: "",
          acknowledged: false,
        },
        {
          id: 405,
          event_id: 2,
          event_code: "HACK-104",
          event_name: "CodeSprint 24-Hour Hackathon",
          rule_code: "BUD-001",
          title: "Actual spend within budget.",
          severity: "info",
          status: "passed",
          source: "deterministic",
          explanation: "₹71,900 spent of ₹92,000 budget (78.2%).",
          suggested_correction: "",
          acknowledged: false,
        },
        {
          id: 406,
          event_id: 2,
          event_code: "HACK-104",
          event_name: "CodeSprint 24-Hour Hackathon",
          rule_code: "TSK-001",
          title: "1 task has no assigned owner.",
          severity: "warning",
          status: "warning",
          source: "deterministic",
          explanation: "\"Assign judging panel coordinators for Demo Day\" is unassigned.",
          suggested_correction: "Assign an owner in Event Workspace.",
          acknowledged: false,
        },
      ],
      checklist_items: [
        { id: 505, title: "Overnight campus access memo signed by Dean", is_completed: true },
        { id: 506, title: "Power load tested across 55 team tables", is_completed: true },
        { id: 507, title: "First-aid kit & overnight guard shift confirmed", is_completed: false },
      ],
    },
    {
      id: 3,
      code: "TECH-308",
      name: "AI & Robotics Symposium",
      event_type: "Symposium / Seminar",
      description:
        "Full-day technical conference featuring keynote talks, autonomous robotics live demos, poster presentations, and industry Q&A panels.",
      event_date: sympDate,
      start_time: "09:30",
      end_time: "17:00",
      venue_name: "Main Auditorium",
      location: "Academic Block A",
      allocated_budget: 55000,
      expected_attendees: 310,
      venue_capacity: 400,
      status: "active",
      verification_status: "verified",
      special_requirements:
        "Dual-screen HDMI switcher, lapel microphones for 4 panelists, and demo-zone power drops in the foyer.",
      additional_notes: "All speaker slide decks collected and tested on auditorium PC.",
      is_demo_seed: true,
      created_at: created,
      updated_at: updated,
      tasks: [
        {
          id: 109,
          title: "Test dual-projector HDMI feed and lapel mics",
          owner: "Pranav Joshi",
          category: "AV & Stage",
          due_at: daysFromNowDate(16),
          status: "completed",
          priority: "high",
          dependency_label: null,
        },
        {
          id: 110,
          title: "Confirm keynote speaker airport pickups & badges",
          owner: "Neha Iyer",
          category: "Hospitality",
          due_at: daysFromNowDate(17),
          status: "completed",
          priority: "medium",
          dependency_label: null,
        },
        {
          id: 111,
          title: "Arrange foyer robotics demo tables & safety tape",
          owner: "Vikram Patel",
          category: "Venue Ops",
          due_at: daysFromNowDate(18),
          status: "completed",
          priority: "medium",
          dependency_label: null,
        },
      ],
      budget_items: [
        {
          id: 208,
          category: "Auditorium AV & Recording",
          planned_amount: 18000,
          actual_amount: 16500,
          vendor: "Campus Media Cell",
          notes: "Livestream capture and 4 wireless lavalier packs",
        },
        {
          id: 209,
          category: "Speaker Travel & Honorarium",
          planned_amount: 22000,
          actual_amount: 20400,
          vendor: "Guest Relations",
          notes: "Local cab transfers, mementos, and hospitality",
        },
        {
          id: 210,
          category: "Tea Breaks & Lunch Boxes",
          planned_amount: 14000,
          actual_amount: 12800,
          vendor: "Faculty Club Kitchen",
          notes: "Morning coffee + lunch for speakers, volunteers, and demo teams",
        },
      ],
      milestones: [
        {
          id: 305,
          event_id: 3,
          event_code: "TECH-308",
          event_name: "AI & Robotics Symposium",
          title: "Auditorium AV dress rehearsal & recording check",
          due_date: daysFromNowDate(17),
          time_label: "15:30",
          owner_role: "AV Lead",
          status: "on_track",
        },
      ],
      checks: [
        {
          id: 407,
          event_id: 3,
          event_code: "TECH-308",
          event_name: "AI & Robotics Symposium",
          rule_code: "CAP-001",
          title: "Attendance within venue capacity.",
          severity: "info",
          status: "passed",
          source: "deterministic",
          explanation: "310 expected guests for a 400-capacity venue.",
          suggested_correction: "",
          acknowledged: false,
        },
        {
          id: 408,
          event_id: 3,
          event_code: "TECH-308",
          event_name: "AI & Robotics Symposium",
          rule_code: "BUD-001",
          title: "Actual spend within budget.",
          severity: "info",
          status: "passed",
          source: "deterministic",
          explanation: "₹49,700 spent of ₹55,000 budget.",
          suggested_correction: "",
          acknowledged: false,
        },
        {
          id: 409,
          event_id: 3,
          event_code: "TECH-308",
          event_name: "AI & Robotics Symposium",
          rule_code: "CHK-001",
          title: "Readiness checklist complete.",
          severity: "info",
          status: "passed",
          source: "deterministic",
          explanation: "All 3 checklist items completed.",
          suggested_correction: "",
          acknowledged: false,
        },
      ],
      checklist_items: [
        { id: 508, title: "Auditorium PA & projector feed verified", is_completed: true },
        { id: 509, title: "Speaker slide decks preloaded on stage laptop", is_completed: true },
        { id: 510, title: "Robotics demo foyer power drops tested", is_completed: true },
      ],
    },
  ];

  const activities: AgentActivityItem[] = [
    {
      id: 601,
      event_id: 1,
      event_code: "FEST-201",
      event_name: "Aarohan Annual Cultural Night",
      agent_name: "Devil's Advocate",
      action_summary: "Flagged 2 critical issues during verification",
      detail: "Attendance over capacity by 100; actual spend ₹5,600 over budget.",
      created_at: hoursAgoIso(2),
    },
    {
      id: 602,
      event_id: 2,
      event_code: "HACK-104",
      event_name: "CodeSprint 24-Hour Hackathon",
      agent_name: "Workhorse",
      action_summary: "Marked Wi-Fi VLAN provisioning task completed",
      detail: "Verified by Siddharth Rao.",
      created_at: hoursAgoIso(5),
    },
    {
      id: 603,
      event_id: 3,
      event_code: "TECH-308",
      event_name: "AI & Robotics Symposium",
      agent_name: "Devil's Advocate",
      action_summary: "Verification passed — event marked verified",
      detail: "Capacity, budget, tasks, and checklist cleared.",
      created_at: hoursAgoIso(9),
    },
    {
      id: 604,
      event_id: 1,
      event_code: "FEST-201",
      event_name: "Aarohan Annual Cultural Night",
      agent_name: "Mastermind",
      action_summary: "Production plan approved",
      detail: "Added 4 tasks and 4 budget categories.",
      created_at: hoursAgoIso(26),
    },
  ];

  return {
    nextId: 1000,
    events,
    activities,
    plans: [],
    changeProposals: [],
  };
}

let memoryFallback: LocalStoreState | null = null;

function hydrateState(state: LocalStoreState): LocalStoreState {
  for (const ev of state.events) {
    if (!ev.venue_layout) {
      ev.venue_layout = buildDefaultVenueLayout(ev);
    }
    if (!ev.weather_contingency) {
      ev.weather_contingency = buildDefaultWeatherContingency(ev);
    }
    ev.checks = ev.checks.map(enrichCheckWithMatrix);
  }
  return state;
}

function loadState(): LocalStoreState {
  if (typeof window === "undefined") {
    if (!memoryFallback) memoryFallback = hydrateState(createSeedState());
    return memoryFallback;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalStoreState;
      if (parsed && Array.isArray(parsed.events)) {
        return hydrateState(parsed);
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed data
  }
  const seeded = hydrateState(createSeedState());
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as LocalStoreState;
      if (legacy && Array.isArray(legacy.events)) {
        const customEvents = legacy.events.filter((e) => !e.is_demo_seed);
        if (customEvents.length > 0) {
          seeded.events = [...customEvents, ...seeded.events];
          seeded.nextId = Math.max(seeded.nextId, legacy.nextId || 1000);
          hydrateState(seeded);
        }
      }
    }
  } catch {
    // Ignore legacy migration errors
  }
  saveState(seeded);
  return seeded;
}

function saveState(state: LocalStoreState): void {
  memoryFallback = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

function allocId(state: LocalStoreState): number {
  const id = state.nextId;
  state.nextId += 1;
  return id;
}

function normalizeTaskStatus(status: string): string {
  return status === "pending" ? "todo" : status;
}

function toEventSummary(ev: StoredEvent): EventSummary {
  const actualExpenditure = ev.budget_items.reduce((sum, b) => sum + b.actual_amount, 0);
  const completedTasks = ev.tasks.filter(
    (t) => normalizeTaskStatus(t.status) === "completed"
  ).length;
  const pendingTasks = ev.tasks.length - completedTasks;
  const criticalRisks = ev.checks.filter(
    (c) => c.severity === "critical" && c.status === "failed" && !c.acknowledged
  ).length;

  return {
    id: ev.id,
    code: ev.code,
    name: ev.name,
    event_type: ev.event_type,
    event_date: ev.event_date,
    start_time: ev.start_time,
    end_time: ev.end_time,
    venue_name: ev.venue_name,
    location: ev.location,
    allocated_budget: ev.allocated_budget,
    actual_expenditure: actualExpenditure,
    expected_attendees: ev.expected_attendees,
    venue_capacity: ev.venue_capacity,
    status: ev.status,
    verification_status: ev.verification_status,
    pending_tasks: pendingTasks,
    completed_tasks: completedTasks,
    critical_risks: criticalRisks,
    is_demo_seed: ev.is_demo_seed,
    created_at: ev.created_at,
    updated_at: ev.updated_at,
  };
}

function toEventDetail(state: LocalStoreState, ev: StoredEvent): EventDetail {
  return {
    summary: toEventSummary(ev),
    description: ev.description,
    special_requirements: ev.special_requirements,
    additional_notes: ev.additional_notes,
    tasks: [...ev.tasks],
    budget_items: [...ev.budget_items],
    milestones: [...ev.milestones],
    checks: ev.checks.map(enrichCheckWithMatrix),
    agent_activity: state.activities.filter((a) => a.event_id === ev.id),
    checklist_items: [...ev.checklist_items],
    venue_layout: ev.venue_layout ?? buildDefaultVenueLayout(ev),
    weather_contingency: ev.weather_contingency ?? buildDefaultWeatherContingency(ev),
  };
}

function appendActivity(
  state: LocalStoreState,
  ev: StoredEvent,
  agentName: "Mastermind" | "Workhorse" | "Devil's Advocate",
  actionSummary: string,
  detail = ""
): void {
  state.activities.unshift({
    id: allocId(state),
    event_id: ev.id,
    event_code: ev.code,
    event_name: ev.name,
    agent_name: agentName,
    action_summary: actionSummary,
    detail,
    created_at: nowIso(),
  });
}

function getSystemStatus(): SystemStatus {
  return {
    demo_mode: true,
    provider_label: "Local Mode",
    database_engine: "Browser Local Storage",
    active_phase: "Standalone Frontend",
  };
}

function requireEvent(state: LocalStoreState, eventId: number): StoredEvent {
  const found = state.events.find((e) => e.id === eventId);
  if (!found) {
    throw new Error(`Event #${eventId} not found.`);
  }
  return found;
}

export function getDashboardData(): DashboardResponse {
  const state = loadState();
  const summaries = state.events.map(toEventSummary);

  const totalAllocated = summaries.reduce((s, e) => s + e.allocated_budget, 0);
  const actualExpenditure = summaries.reduce((s, e) => s + e.actual_expenditure, 0);
  const budgetUtilPct =
    totalAllocated > 0 ? Number(((actualExpenditure / totalAllocated) * 100).toFixed(1)) : 0;

  const allChecks = state.events.flatMap((ev) => ev.checks);
  const attentionQueue = allChecks
    .filter((c) => c.status !== "passed")
    .sort((a, b) => {
      if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
      if (a.severity !== b.severity) return a.severity === "critical" ? -1 : 1;
      return a.id - b.id;
    });

  const criticalRisks = allChecks.filter(
    (c) => c.severity === "critical" && c.status === "failed" && !c.acknowledged
  ).length;
  const warningRisks = allChecks.filter(
    (c) => c.status === "warning" && !c.acknowledged
  ).length;

  const metrics: DashboardMetrics = {
    active_events: summaries.length,
    total_allocated_budget: totalAllocated,
    actual_expenditure: actualExpenditure,
    budget_utilization_pct: budgetUtilPct,
    pending_tasks: summaries.reduce((s, e) => s + e.pending_tasks, 0),
    completed_tasks: summaries.reduce((s, e) => s + e.completed_tasks, 0),
    critical_risks: criticalRisks,
    warning_risks: warningRisks,
    verified_events: summaries.filter((e) => e.verification_status === "verified").length,
  };

  const upcomingMilestones = state.events
    .flatMap((ev) => ev.milestones)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  return {
    system: getSystemStatus(),
    metrics,
    attention_queue: attentionQueue,
    events: summaries,
    upcoming_milestones: upcomingMilestones,
    recent_agent_activity: state.activities.slice(0, 6),
  };
}

export function listEvents(): EventSummary[] {
  const state = loadState();
  return state.events.map(toEventSummary);
}

export function getEventDetailData(eventId: number): EventDetail {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  return toEventDetail(state, ev);
}

export function createEventRecord(payload: EventCreatePayload): EventDetail {
  const state = loadState();
  const id = allocId(state);
  const prefix = payload.event_type
    .replace(/[^A-Za-z]/g, "")
    .slice(0, 4)
    .toUpperCase() || "EVNT";
  const code = `${prefix}-${100 + state.events.length + 1}`;
  const ts = nowIso();

  const created: StoredEvent = {
    id,
    code,
    name: payload.name,
    event_type: payload.event_type,
    description: payload.description,
    event_date: payload.event_date,
    start_time: payload.start_time,
    end_time: payload.end_time,
    venue_name: payload.venue_name,
    location: payload.location,
    allocated_budget: payload.allocated_budget,
    expected_attendees: payload.expected_attendees,
    venue_capacity: payload.venue_capacity,
    status: "planning",
    verification_status: "needs_review",
    special_requirements: payload.special_requirements,
    additional_notes: payload.additional_notes,
    is_demo_seed: false,
    created_at: ts,
    updated_at: ts,
    tasks: [],
    budget_items: [],
    milestones: [
      {
        id: allocId(state),
        event_id: id,
        event_code: code,
        event_name: payload.name,
        title: "Final readiness & venue setup review",
        due_date: payload.event_date,
        time_label: payload.start_time,
        owner_role: "Event Lead",
        status: "upcoming",
      },
    ],
    checks: [],
    checklist_items: [],
  };

  state.events.unshift(created);
  appendActivity(
    state,
    created,
    "Workhorse",
    `Created event: ${created.name}`,
    `${created.event_date} · ${created.venue_name}`
  );
  saveState(state);
  return toEventDetail(state, created);
}

export function toggleCheckAcknowledgement(checkId: number): AttentionItem {
  const state = loadState();
  for (const ev of state.events) {
    const check = ev.checks.find((c) => c.id === checkId);
    if (check) {
      check.acknowledged = !check.acknowledged;
      ev.updated_at = nowIso();
      appendActivity(
        state,
        ev,
        "Devil's Advocate",
        check.acknowledged ? "Acknowledged alert" : "Reopened alert",
        check.title
      );
      saveState(state);
      return { ...check };
    }
  }
  throw new Error("Verification check not found.");
}

export function addTaskRecord(eventId: number, payload: TaskPayload): TaskItem {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const task: TaskItem = {
    id: allocId(state),
    title: payload.title,
    owner: payload.owner || "Unassigned",
    category: "Operations",
    due_at: payload.due_at,
    status: payload.status || "todo",
    priority: payload.priority || "medium",
    dependency_label: null,
  };
  ev.tasks.unshift(task);
  ev.updated_at = nowIso();
  appendActivity(
    state,
    ev,
    "Workhorse",
    `Added task: ${task.title}`,
    `Assigned to ${task.owner} · Due ${task.due_at}`
  );
  saveState(state);
  return { ...task };
}

export function updateTaskRecord(
  eventId: number,
  taskId: number,
  payload: Partial<TaskPayload>
): TaskItem {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const task = ev.tasks.find((t) => t.id === taskId);
  if (!task) throw new Error(`Task #${taskId} not found.`);

  if (payload.title !== undefined) task.title = payload.title;
  if (payload.owner !== undefined) task.owner = payload.owner;
  if (payload.due_at !== undefined) task.due_at = payload.due_at;
  if (payload.status !== undefined) task.status = payload.status;
  if (payload.priority !== undefined) task.priority = payload.priority;

  ev.updated_at = nowIso();
  appendActivity(
    state,
    ev,
    "Workhorse",
    `Updated task: ${task.title}`,
    `Status: ${task.status} · Owner: ${task.owner}`
  );
  saveState(state);
  return { ...task };
}

export function removeTaskRecord(eventId: number, taskId: number): void {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const idx = ev.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) throw new Error(`Task #${taskId} not found.`);
  const [removed] = ev.tasks.splice(idx, 1);
  ev.updated_at = nowIso();
  appendActivity(state, ev, "Workhorse", `Removed task: ${removed.title}`);
  saveState(state);
}

export function addBudgetRecord(eventId: number, payload: BudgetItemPayload): BudgetItem {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const item: BudgetItem = {
    id: allocId(state),
    category: payload.category,
    planned_amount: payload.planned_amount,
    actual_amount: payload.actual_amount,
    vendor: payload.description || "Direct allocation",
    notes: payload.description || "",
  };
  ev.budget_items.push(item);
  ev.updated_at = nowIso();
  appendActivity(
    state,
    ev,
    "Workhorse",
    `Recorded budget line: ${item.category}`,
    `Planned ₹${item.planned_amount.toLocaleString("en-IN")} · Actual ₹${item.actual_amount.toLocaleString("en-IN")}`
  );
  saveState(state);
  return { ...item };
}

export function removeBudgetRecord(eventId: number, itemId: number): void {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const idx = ev.budget_items.findIndex((b) => b.id === itemId);
  if (idx === -1) throw new Error(`Budget item #${itemId} not found.`);
  const [removed] = ev.budget_items.splice(idx, 1);
  ev.updated_at = nowIso();
  appendActivity(state, ev, "Workhorse", `Removed budget entry: ${removed.category}`);
  saveState(state);
}

export function addChecklistRecord(eventId: number, title: string): ChecklistItem {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const item: ChecklistItem = {
    id: allocId(state),
    title,
    is_completed: false,
  };
  ev.checklist_items.push(item);
  ev.updated_at = nowIso();
  saveState(state);
  return { ...item };
}

export function updateChecklistRecord(
  eventId: number,
  itemId: number,
  isCompleted: boolean
): ChecklistItem {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const item = ev.checklist_items.find((c) => c.id === itemId);
  if (!item) throw new Error(`Checklist item #${itemId} not found.`);
  item.is_completed = isCompleted;
  ev.updated_at = nowIso();
  saveState(state);
  return { ...item };
}

export function removeChecklistRecord(eventId: number, itemId: number): void {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const idx = ev.checklist_items.findIndex((c) => c.id === itemId);
  if (idx === -1) throw new Error(`Checklist item #${itemId} not found.`);
  ev.checklist_items.splice(idx, 1);
  ev.updated_at = nowIso();
  saveState(state);
}

function buildLocalMastermindPlan(ev: StoredEvent): MastermindPlanData {
  const total = Math.max(ev.allocated_budget, 10000);
  const stageAmt = Math.round(total * 0.35);
  const avAmt = Math.round(total * 0.25);
  const hospAmt = Math.round(total * 0.2);
  const safetyAmt = Math.round(total * 0.12);
  const contingencyAmt = Math.max(0, total - (stageAmt + avAmt + hospAmt + safetyAmt));

  const evDate = ev.event_date || daysFromNowDate(10);

  return {
    event_strategy: `Deliver ${ev.name} (${ev.event_type}) at ${ev.venue_name} for ${ev.expected_attendees} attendees within the ₹${ev.allocated_budget.toLocaleString("en-IN")} ceiling by locking vendor quotes early, staging load-in 4 hours prior to doors, and maintaining a dedicated contingency buffer.`,
    tasks: [
      {
        title: `Lock venue layout & floor plan for ${ev.venue_name}`,
        description: `Confirm seating, entry/exit flow, and stage footprint for ${ev.expected_attendees} guests.`,
        priority: "critical",
        deadline: evDate,
        owner_role: "Venue Coordinator",
      },
      {
        title: "Finalize AV, lighting, and power backup vendor order",
        description: "Confirm equipment list, load-in slot, and soundcheck window.",
        priority: "high",
        deadline: evDate,
        owner_role: "Technical Lead",
      },
      {
        title: "Confirm catering, water stations, and volunteer meals",
        description: "Align quantities with final registration headcount.",
        priority: "medium",
        deadline: evDate,
        owner_role: "Hospitality Lead",
      },
      {
        title: "Brief security stewards and verify emergency clearances",
        description: "Walk through entry screening, first-aid placement, and egress signage.",
        priority: "high",
        deadline: evDate,
        owner_role: "Safety Coordinator",
      },
    ],
    budget_allocations: [
      {
        category: "Venue & Stage Setup",
        description: "Staging, furniture, signage, and venue utilities",
        planned_amount: stageAmt,
      },
      {
        category: "Audio, Visual & Power",
        description: "Sound system, microphones, lighting, and backup power",
        planned_amount: avAmt,
      },
      {
        category: "Hospitality & Catering",
        description: "Guest refreshments, speaker meals, and volunteer catering",
        planned_amount: hospAmt,
      },
      {
        category: "Safety, Security & Permits",
        description: "Stewards, barricades, first-aid, and campus approvals",
        planned_amount: safetyAmt,
      },
      {
        category: "Contingency Reserve",
        description: "Unallocated buffer for last-minute operational adjustments",
        planned_amount: contingencyAmt,
      },
    ],
    preparation_timeline: [
      {
        phase_label: "T-14 Days · Vendor Lock",
        timeframe: "2 weeks prior",
        milestone: "Confirm venue booking, primary AV quotes, and campus permits.",
      },
      {
        phase_label: "T-7 Days · Logistics Review",
        timeframe: "1 week prior",
        milestone: "Freeze attendee headcount, volunteer rosters, and run-of-show cues.",
      },
      {
        phase_label: "T-1 Day · Technical Walk",
        timeframe: "24 hours prior",
        milestone: "Complete site walkthrough, power drop check, and signage delivery.",
      },
      {
        phase_label: "Event Day · Show Control",
        timeframe: `${ev.start_time}–${ev.end_time}`,
        milestone: "Soundcheck 2 hours before doors, gate check-in, and closeout audit.",
      },
    ],
    potential_risks: [
      {
        title: "Last-minute vendor surcharge or equipment delay",
        severity: "high",
        mitigation: "Lock written delivery windows 72 hours ahead and hold 8% contingency reserve.",
      },
      {
        title: "Check-in queue congestion at peak arrival",
        severity: "medium",
        mitigation: "Open 2 parallel badge desks 45 minutes before start time with QR pre-check.",
      },
      ...(ev.venue_capacity !== null && ev.expected_attendees > ev.venue_capacity
        ? [
            {
              title: "Projected crowd exceeds certified venue capacity",
              severity: "critical",
              mitigation: `Reduce confirmed passes to ${ev.venue_capacity} or secure an approved overflow zone.`,
            },
          ]
        : []),
    ],
  };
}

export function listMastermindPlans(eventId: number): ProposedPlan[] {
  const state = loadState();
  return state.plans.filter((p) => p.event_id === eventId);
}

export function createMastermindPlan(eventId: number): ProposedPlan {
  const state = loadState();
  const ev = requireEvent(state, eventId);

  const proposal: ProposedPlan = {
    id: allocId(state),
    event_id: ev.id,
    status: "pending",
    source: "local",
    model_name: "Local planner template",
    is_demo: true,
    plan: buildLocalMastermindPlan(ev),
    created_at: nowIso(),
    approved_at: null,
  };

  state.plans.unshift(proposal);
  appendActivity(
    state,
    ev,
    "Mastermind",
    "Generated draft event plan",
    `${proposal.plan.tasks.length} tasks and ${proposal.plan.budget_allocations.length} budget categories.`
  );
  saveState(state);
  return { ...proposal };
}

export function approveMastermindPlanRecord(
  eventId: number,
  planId: number
): MastermindApprovalResponse {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const plan = state.plans.find((p) => p.id === planId && p.event_id === eventId);
  if (!plan) throw new Error("Draft plan not found.");

  if (plan.status === "approved") {
    return { plan: { ...plan }, tasks_added: 0, budget_items_added: 0 };
  }

  let tasksAdded = 0;
  for (const t of plan.plan.tasks) {
    ev.tasks.push({
      id: allocId(state),
      title: t.title,
      owner: t.owner_role,
      category: "Mastermind Plan",
      due_at: t.deadline,
      status: "todo",
      priority: t.priority,
      dependency_label: null,
    });
    tasksAdded += 1;
  }

  let budgetAdded = 0;
  for (const b of plan.plan.budget_allocations) {
    ev.budget_items.push({
      id: allocId(state),
      category: b.category,
      planned_amount: b.planned_amount,
      actual_amount: 0,
      vendor: "Planned Allocation",
      notes: b.description,
    });
    budgetAdded += 1;
  }

  plan.status = "approved";
  plan.approved_at = nowIso();
  if (ev.status === "planning") {
    ev.status = "active";
  }
  ev.updated_at = nowIso();

  appendActivity(
    state,
    ev,
    "Mastermind",
    "Approved event plan",
    `Added ${tasksAdded} tasks and ${budgetAdded} budget categories.`
  );
  saveState(state);

  return {
    plan: { ...plan },
    tasks_added: tasksAdded,
    budget_items_added: budgetAdded,
  };
}

export function listActivity(eventId?: number, agentName?: string): AgentActivityItem[] {
  const state = loadState();
  return state.activities.filter((item) => {
    if (eventId !== undefined && item.event_id !== eventId) return false;
    if (agentName && item.agent_name !== agentName) return false;
    return true;
  });
}

export function listVerificationChecks(eventId?: number): AttentionItem[] {
  const state = loadState();
  if (eventId !== undefined) {
    const ev = state.events.find((e) => e.id === eventId);
    return ev ? [...ev.checks] : [];
  }
  return state.events.flatMap((ev) => ev.checks);
}

export function runVerificationRules(eventId: number): VerificationRunResponse {
  const state = loadState();
  const ev = requireEvent(state, eventId);

  const checks: AttentionItem[] = [];
  const totalPlanned = ev.budget_items.reduce((s, b) => s + b.planned_amount, 0);
  const totalActual = ev.budget_items.reduce((s, b) => s + b.actual_amount, 0);

  // Rule 1: Venue capacity
  if (ev.venue_capacity !== null && ev.expected_attendees > ev.venue_capacity) {
    const over = ev.expected_attendees - ev.venue_capacity;
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "CAP-001",
      title: `Attendance exceeds venue capacity by ${over}.`,
      severity: "critical",
      status: "failed",
      source: "deterministic",
      explanation: `${ev.expected_attendees} expected guests for a ${ev.venue_capacity}-capacity venue (${ev.venue_name}).`,
      suggested_correction: `Cap registrations at ${ev.venue_capacity} or move to a larger venue.`,
      acknowledged: false,
    });
  } else {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "CAP-001",
      title: "Attendance within venue capacity.",
      severity: "info",
      status: "passed",
      source: "deterministic",
      explanation:
        ev.venue_capacity !== null
          ? `${ev.expected_attendees} expected guests for a ${ev.venue_capacity}-capacity venue.`
          : `${ev.expected_attendees} expected guests recorded.`,
      suggested_correction: "",
      acknowledged: false,
    });
  }

  // Rule 2: Actual spend vs budget ceiling
  if (totalActual > ev.allocated_budget) {
    const overrun = totalActual - ev.allocated_budget;
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "BUD-001",
      title: `Actual spend exceeds budget by ₹${overrun.toLocaleString("en-IN")}.`,
      severity: "critical",
      status: "failed",
      source: "deterministic",
      explanation: `Recorded spend is ₹${totalActual.toLocaleString("en-IN")} against a ₹${ev.allocated_budget.toLocaleString("en-IN")} budget.`,
      suggested_correction: "Trim discretionary expenses or revise the budget in Change Impact.",
      acknowledged: false,
    });
  } else {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "BUD-001",
      title: "Actual spend within budget.",
      severity: "info",
      status: "passed",
      source: "deterministic",
      explanation: `₹${totalActual.toLocaleString("en-IN")} spent of ₹${ev.allocated_budget.toLocaleString("en-IN")} budget.`,
      suggested_correction: "",
      acknowledged: false,
    });
  }

  // Rule 3: Planned budget vs ceiling
  if (totalPlanned > ev.allocated_budget) {
    const plannedOver = totalPlanned - ev.allocated_budget;
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "BUD-002",
      title: `Planned expenses exceed budget by ₹${plannedOver.toLocaleString("en-IN")}.`,
      severity: "warning",
      status: "warning",
      source: "deterministic",
      explanation: `Planned expenses total ₹${totalPlanned.toLocaleString("en-IN")} against a ₹${ev.allocated_budget.toLocaleString("en-IN")} budget.`,
      suggested_correction: "Rebalance planned allocations before approving new spend.",
      acknowledged: false,
    });
  }

  // Rule 4: Task ownership & blocked tasks
  const blockedTasks = ev.tasks.filter((t) => normalizeTaskStatus(t.status) === "blocked");
  const unassignedTasks = ev.tasks.filter(
    (t) => !t.owner.trim() || t.owner.trim().toLowerCase() === "unassigned"
  );
  if (blockedTasks.length > 0 || unassignedTasks.length > 0) {
    const parts: string[] = [];
    if (blockedTasks.length > 0) {
      parts.push(`${blockedTasks.length} blocked ${blockedTasks.length === 1 ? "task" : "tasks"}`);
    }
    if (unassignedTasks.length > 0) {
      parts.push(`${unassignedTasks.length} unassigned ${unassignedTasks.length === 1 ? "task" : "tasks"}`);
    }
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "TSK-001",
      title: `${parts.join(" and ")} need attention.`,
      severity: "warning",
      status: "warning",
      source: "deterministic",
      explanation: `Task list currently has ${parts.join(" and ")}.`,
      suggested_correction: "Assign owners and unblock critical tasks in Event Workspace.",
      acknowledged: false,
    });
  } else {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "TSK-001",
      title: "All tasks assigned with no blockers.",
      severity: "info",
      status: "passed",
      source: "deterministic",
      explanation:
        ev.tasks.length > 0
          ? `${ev.tasks.length} tasks have assigned owners.`
          : "No blocked or unassigned tasks.",
      suggested_correction: "",
      acknowledged: false,
    });
  }

  // Rule 5: Checklist coverage
  const remainingChecklist = ev.checklist_items.filter((c) => !c.is_completed).length;
  if (ev.checklist_items.length === 0) {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "CHK-001",
      title: "Readiness checklist is empty.",
      severity: "warning",
      status: "warning",
      source: "deterministic",
      explanation: "No pre-event checklist items recorded.",
      suggested_correction: "Add key checks in the Checklist tab.",
      acknowledged: false,
    });
  } else if (remainingChecklist > 0) {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "CHK-001",
      title: `${remainingChecklist} checklist ${remainingChecklist === 1 ? "item" : "items"} incomplete.`,
      severity: "warning",
      status: "warning",
      source: "deterministic",
      explanation: `${remainingChecklist} of ${ev.checklist_items.length} readiness items pending.`,
      suggested_correction: "Complete remaining items before event day.",
      acknowledged: false,
    });
  } else {
    checks.push({
      id: allocId(state),
      event_id: ev.id,
      event_code: ev.code,
      event_name: ev.name,
      rule_code: "CHK-001",
      title: "Readiness checklist complete.",
      severity: "info",
      status: "passed",
      source: "deterministic",
      explanation: `All ${ev.checklist_items.length} checklist items completed.`,
      suggested_correction: "",
      acknowledged: false,
    });
  }

  const enrichedChecks = checks.map(enrichCheckWithMatrix);
  const failedCount = enrichedChecks.filter((c) => c.status === "failed").length;
  const warningCount = enrichedChecks.filter((c) => c.status === "warning").length;
  const passedCount = enrichedChecks.filter((c) => c.status === "passed").length;

  const verificationStatus =
    failedCount > 0 ? "failed" : warningCount > 0 ? "needs_review" : "verified";

  ev.checks = enrichedChecks;
  ev.verification_status = verificationStatus;
  ev.updated_at = nowIso();

  appendActivity(
    state,
    ev,
    "Devil's Advocate",
    `Verification completed: ${verificationStatus.replace("_", " ")}`,
    `${passedCount} passed, ${failedCount} failed, ${warningCount} warnings.`
  );
  saveState(state);

  return {
    event_id: ev.id,
    verification_status: verificationStatus,
    passed_count: passedCount,
    failed_count: failedCount,
    warning_count: warningCount,
    ai_review_ran: false,
    checks: [...enrichedChecks],
  };
}

export function listChangeProposals(eventId: number): ChangeProposal[] {
  const state = loadState();
  return state.changeProposals.filter((p) => p.event_id === eventId);
}

export function simulateChangeProposal(
  eventId: number,
  payload: ChangeSimulatePayload
): ChangeProposal {
  const state = loadState();
  const ev = requireEvent(state, eventId);

  const beforeBudget = ev.allocated_budget;
  const afterBudget = payload.new_allocated_budget ?? beforeBudget;
  const beforeAttendees = ev.expected_attendees;
  const afterAttendees = payload.new_expected_attendees ?? beforeAttendees;
  const beforeDuration = computeDurationHours(ev.start_time, ev.end_time);
  const afterDuration =
    payload.duration_hours !== undefined && payload.duration_hours > 0
      ? payload.duration_hours
      : beforeDuration;
  const durationDeltaHrs = Math.round((afterDuration - beforeDuration) * 10) / 10;
  // Estimate ₹3,500/hr staffing, AV & utility shift for duration changes
  const durationCostDelta =
    durationDeltaHrs !== 0 ? Math.round(durationDeltaHrs * 3500) : 0;

  const beforeVenueName = ev.venue_name;
  const afterVenueName = payload.alt_venue_name?.trim()
    ? payload.alt_venue_name.trim()
    : beforeVenueName;
  const afterVenueCapacity =
    payload.alt_venue_capacity !== undefined
      ? payload.alt_venue_capacity
      : ev.venue_capacity;
  const venueCostDelta = payload.venue_cost_delta ?? 0;

  const totalCostDelta = payload.cost_delta + durationCostDelta + venueCostDelta;

  const beforePlannedTotal = ev.budget_items.reduce((s, b) => s + b.planned_amount, 0);
  const beforeActualTotal = ev.budget_items.reduce((s, b) => s + b.actual_amount, 0);
  const afterPlannedTotal = Math.max(0, beforePlannedTotal + totalCostDelta);

  const beforeRemaining = beforeBudget - Math.max(beforePlannedTotal, beforeActualTotal);
  const afterRemaining =
    afterBudget -
    Math.max(afterPlannedTotal, beforeActualTotal + Math.max(0, totalCostDelta));

  const targetItem =
    payload.budget_item_id !== undefined
      ? ev.budget_items.find((b) => b.id === payload.budget_item_id) ?? null
      : null;

  const affectedCategories: AffectedCategory[] = [];
  if (payload.cost_delta !== 0 || targetItem || payload.target_category) {
    const beforeCat = targetItem ? targetItem.planned_amount : 0;
    const afterCat = Math.max(0, beforeCat + payload.cost_delta);
    if (payload.cost_delta !== 0) {
      affectedCategories.push({
        category: targetItem ? targetItem.category : payload.target_category || "Adjustment",
        before_planned: beforeCat,
        after_planned: afterCat,
        delta: afterCat - beforeCat,
        note: payload.reason || (targetItem ? "Updated planned allocation" : "New adjustment line"),
      });
    }
  }
  if (durationCostDelta !== 0) {
    affectedCategories.push({
      category: "Extended Crew & Utilities",
      before_planned: 0,
      after_planned: Math.max(0, durationCostDelta),
      delta: durationCostDelta,
      note: `Duration ${beforeDuration}h → ${afterDuration}h (${durationDeltaHrs > 0 ? "+" : ""}${durationDeltaHrs}h)`,
    });
  }
  if (venueCostDelta !== 0 || afterVenueName !== beforeVenueName) {
    affectedCategories.push({
      category: `Venue Shift (${afterVenueName})`,
      before_planned: 0,
      after_planned: Math.max(0, venueCostDelta),
      delta: venueCostDelta,
      note:
        afterVenueName !== beforeVenueName
          ? `Relocate from ${beforeVenueName}`
          : "Venue surcharge adjustment",
    });
  }

  const riskFindings: string[] = [];
  const rebalancingSuggestions: string[] = [];
  const affectedTasks: string[] = [];

  if (afterRemaining < 0) {
    const shortfall = Math.abs(afterRemaining);
    riskFindings.push(`Projected spend exceeds budget by ₹${shortfall.toLocaleString("en-IN")}.`);
    rebalancingSuggestions.push(
      `Raise budget by ₹${shortfall.toLocaleString("en-IN")} or trim discretionary categories.`
    );
    const largest = [...ev.budget_items].sort((a, b) => b.planned_amount - a.planned_amount)[0];
    if (largest) {
      rebalancingSuggestions.push(
        `Review ${largest.category} (₹${largest.planned_amount.toLocaleString("en-IN")}) for savings.`
      );
    }
  }

  if (afterVenueCapacity !== null && afterAttendees > afterVenueCapacity) {
    riskFindings.push(
      `Attendance exceeds ${afterVenueName} capacity by ${afterAttendees - afterVenueCapacity}.`
    );
    affectedTasks.push("Update entry barricading and crowd safety plan.");
  }

  if (durationDeltaHrs > 0) {
    affectedTasks.push(
      `Extend security, AV crew, and municipal curfew permits by +${durationDeltaHrs}h.`
    );
  }
  if (afterVenueName !== beforeVenueName) {
    affectedTasks.push(
      `Re-issue vendor load-in schedule and signage for ${afterVenueName}.`
    );
  }
  if (afterAttendees !== beforeAttendees) {
    affectedTasks.push(
      `Adjust catering and registration headcount to ${afterAttendees} guests.`
    );
  }
  if (payload.cost_delta > 0) {
    affectedTasks.push(
      `Re-approve vendor purchase order for ${affectedCategories[0]?.category ?? "Budget"}.`
    );
  }

  const projectedStatus = riskFindings.length > 0 ? "failed" : "verified";

  const summaryParts: string[] = [];
  if (totalCostDelta !== 0) {
    summaryParts.push(
      `${totalCostDelta > 0 ? "+" : ""}₹${totalCostDelta.toLocaleString("en-IN")} net cost impact`
    );
  }
  if (afterBudget !== beforeBudget) {
    summaryParts.push(`budget ₹${beforeBudget.toLocaleString("en-IN")} → ₹${afterBudget.toLocaleString("en-IN")}`);
  }
  if (afterAttendees !== beforeAttendees) {
    summaryParts.push(`guests ${beforeAttendees} → ${afterAttendees}`);
  }
  if (durationDeltaHrs !== 0) {
    summaryParts.push(`duration ${beforeDuration}h → ${afterDuration}h`);
  }
  if (afterVenueName !== beforeVenueName) {
    summaryParts.push(`venue → ${afterVenueName}`);
  }

  const scenarioNumber =
    state.changeProposals.filter((p) => p.event_id === ev.id).length + 1;
  const scenarioName =
    payload.scenario_name?.trim() || `Scenario ${scenarioNumber}`;

  const data: ChangeImpactData = {
    scenario_name: scenarioName,
    before_budget: beforeBudget,
    after_budget: afterBudget,
    before_planned_total: beforePlannedTotal,
    after_planned_total: afterPlannedTotal,
    before_actual_total: beforeActualTotal,
    before_remaining: beforeRemaining,
    after_remaining: afterRemaining,
    before_attendees: beforeAttendees,
    after_attendees: afterAttendees,
    before_duration_hours: beforeDuration,
    after_duration_hours: afterDuration,
    duration_cost_delta: durationCostDelta,
    before_venue_name: beforeVenueName,
    after_venue_name: afterVenueName,
    venue_capacity: ev.venue_capacity,
    after_venue_capacity: afterVenueCapacity,
    venue_cost_delta: venueCostDelta,
    budget_item_id: targetItem ? targetItem.id : null,
    target_category: targetItem ? targetItem.category : payload.target_category,
    cost_delta: payload.cost_delta,
    reason: payload.reason,
    impact_summary:
      summaryParts.length > 0
        ? summaryParts.join(" · ")
        : "Baseline parameters unchanged.",
    affected_categories: affectedCategories,
    rebalancing_suggestions: rebalancingSuggestions,
    affected_tasks: affectedTasks,
    risk_findings: riskFindings,
    projected_verification_status: projectedStatus,
  };

  const proposal: ChangeProposal = {
    id: allocId(state),
    event_id: ev.id,
    status: "pending",
    data,
    created_at: nowIso(),
    approved_at: null,
  };

  state.changeProposals.unshift(proposal);
  appendActivity(
    state,
    ev,
    "Workhorse",
    `Simulated scenario: ${scenarioName}`,
    data.impact_summary
  );
  saveState(state);
  return { ...proposal };
}

export function approveChangeProposalRecord(
  eventId: number,
  proposalId: number
): ChangeProposal {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const proposal = state.changeProposals.find(
    (p) => p.id === proposalId && p.event_id === eventId
  );
  if (!proposal) throw new Error("Change simulation not found.");

  if (proposal.status !== "approved") {
    ev.allocated_budget = proposal.data.after_budget;
    ev.expected_attendees = proposal.data.after_attendees;

    if (proposal.data.after_venue_name && proposal.data.after_venue_name !== ev.venue_name) {
      ev.venue_name = proposal.data.after_venue_name;
    }
    if (proposal.data.after_venue_capacity !== undefined) {
      ev.venue_capacity = proposal.data.after_venue_capacity;
    }
    if (proposal.data.after_duration_hours !== proposal.data.before_duration_hours) {
      ev.end_time = addHoursToTime(ev.start_time, proposal.data.after_duration_hours);
    }

    if (proposal.data.cost_delta !== 0) {
      if (proposal.data.budget_item_id !== null) {
        const target = ev.budget_items.find((b) => b.id === proposal.data.budget_item_id);
        if (target) {
          target.planned_amount = Math.max(0, target.planned_amount + proposal.data.cost_delta);
          if (proposal.data.reason) {
            target.notes = proposal.data.reason;
          }
        }
      } else if (proposal.data.target_category) {
        ev.budget_items.push({
          id: allocId(state),
          category: proposal.data.target_category,
          planned_amount: Math.max(0, proposal.data.cost_delta),
          actual_amount: 0,
          vendor: "Scenario Adjustment",
          notes: proposal.data.reason || `Applied from ${proposal.data.scenario_name}`,
        });
      }
    }

    const extraDelta = (proposal.data.duration_cost_delta || 0) + (proposal.data.venue_cost_delta || 0);
    if (extraDelta !== 0) {
      ev.budget_items.push({
        id: allocId(state),
        category: proposal.data.venue_cost_delta ? "Venue & Duration Adjustment" : "Extended Duration Ops",
        planned_amount: Math.max(0, extraDelta),
        actual_amount: 0,
        vendor: "Scenario Adjustment",
        notes: `Applied from ${proposal.data.scenario_name}`,
      });
    }

    proposal.status = "approved";
    proposal.approved_at = nowIso();
    ev.updated_at = nowIso();

    appendActivity(
      state,
      ev,
      "Workhorse",
      `Approved & applied scenario: ${proposal.data.scenario_name || "Update"}`,
      proposal.data.impact_summary
    );
    saveState(state);
    // Re-evaluate verification rules against updated event values
    runVerificationRules(eventId);
  }

  return { ...proposal };
}

export function deleteChangeProposalRecord(eventId: number, proposalId: number): void {
  const state = loadState();
  const idx = state.changeProposals.findIndex(
    (p) => p.id === proposalId && p.event_id === eventId
  );
  if (idx === -1) return;
  state.changeProposals.splice(idx, 1);
  saveState(state);
}

export function saveVenueLayoutRecord(
  eventId: number,
  layout: VenueLayout
): VenueLayout {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const saved: VenueLayout = {
    ...layout,
    elements: layout.elements.map((el) => ({ ...el })),
    saved_at: nowIso(),
  };
  ev.venue_layout = saved;
  ev.updated_at = nowIso();
  appendActivity(
    state,
    ev,
    "Workhorse",
    "Saved 3D Digital Twin venue layout",
    `${saved.width_meters}m × ${saved.depth_meters}m · ${saved.elements.length} zones configured.`
  );
  saveState(state);
  return saved;
}

export function resetVenueLayoutRecord(eventId: number): VenueLayout {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const reset = buildDefaultVenueLayout(ev);
  reset.saved_at = nowIso();
  ev.venue_layout = reset;
  ev.updated_at = nowIso();
  saveState(state);
  return reset;
}

export function toggleWeatherActionRecord(
  eventId: number,
  actionId: string
): WeatherContingency {
  const state = loadState();
  const ev = requireEvent(state, eventId);
  const weather = ev.weather_contingency ?? buildDefaultWeatherContingency(ev);
  weather.actions = weather.actions.map((a) =>
    a.id === actionId ? { ...a, completed: !a.completed } : a
  );
  ev.weather_contingency = weather;
  ev.updated_at = nowIso();
  saveState(state);
  return { ...weather, actions: [...weather.actions] };
}
