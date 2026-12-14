import type {
  AgentActivityItem,
  AttentionItem,
  BudgetItem,
  BudgetItemPayload,
  ChangeProposal,
  ChangeSimulatePayload,
  ChecklistItem,
  DashboardResponse,
  EventCreatePayload,
  EventDetail,
  EventSummary,
  MastermindApprovalResponse,
  ProposedPlan,
  TaskItem,
  TaskPayload,
  VenueLayout,
  VerificationRunResponse,
  WeatherContingency,
} from "../types/operations";
import {
  addBudgetRecord,
  addChecklistRecord,
  addTaskRecord,
  approveChangeProposalRecord,
  approveMastermindPlanRecord,
  createEventRecord,
  createMastermindPlan,
  deleteChangeProposalRecord,
  getDashboardData,
  getEventDetailData,
  listActivity,
  listChangeProposals,
  listEvents,
  listMastermindPlans,
  listVerificationChecks,
  removeBudgetRecord,
  removeChecklistRecord,
  removeTaskRecord,
  resetVenueLayoutRecord,
  runVerificationRules,
  saveVenueLayoutRecord,
  simulateChangeProposal,
  toggleCheckAcknowledgement,
  toggleWeatherActionRecord,
  updateChecklistRecord,
  updateTaskRecord,
} from "./localStore";

export class ApiError extends Error {
  fieldErrors: Record<string, string>;

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.fieldErrors = fieldErrors;
  }
}

export async function fetchDashboard(): Promise<DashboardResponse> {
  return getDashboardData();
}

export async function fetchEvents(): Promise<EventSummary[]> {
  return listEvents();
}

export async function fetchEventDetail(eventId: number): Promise<EventDetail> {
  return getEventDetailData(eventId);
}

export async function createEvent(payload: EventCreatePayload): Promise<EventDetail> {
  return createEventRecord(payload);
}

export async function toggleAcknowledgeCheck(checkId: number): Promise<AttentionItem> {
  return toggleCheckAcknowledgement(checkId);
}

export async function createTask(eventId: number, payload: TaskPayload): Promise<TaskItem> {
  return addTaskRecord(eventId, payload);
}

export async function updateTask(
  eventId: number,
  taskId: number,
  payload: Partial<TaskPayload>
): Promise<TaskItem> {
  return updateTaskRecord(eventId, taskId, payload);
}

export async function deleteTask(eventId: number, taskId: number): Promise<void> {
  removeTaskRecord(eventId, taskId);
}

export async function createBudgetItem(
  eventId: number,
  payload: BudgetItemPayload
): Promise<BudgetItem> {
  return addBudgetRecord(eventId, payload);
}

export async function deleteBudgetItem(eventId: number, itemId: number): Promise<void> {
  removeBudgetRecord(eventId, itemId);
}

export async function createChecklistItem(
  eventId: number,
  title: string
): Promise<ChecklistItem> {
  return addChecklistRecord(eventId, title);
}

export async function updateChecklistItem(
  eventId: number,
  itemId: number,
  is_completed: boolean
): Promise<ChecklistItem> {
  return updateChecklistRecord(eventId, itemId, is_completed);
}

export async function deleteChecklistItem(eventId: number, itemId: number): Promise<void> {
  removeChecklistRecord(eventId, itemId);
}

export async function fetchMastermindPlans(eventId: number): Promise<ProposedPlan[]> {
  return listMastermindPlans(eventId);
}

export async function generateMastermindPlan(
  eventId: number,
  _forceDemo = false
): Promise<ProposedPlan> {
  return createMastermindPlan(eventId);
}

export async function approveMastermindPlan(
  eventId: number,
  planId: number
): Promise<MastermindApprovalResponse> {
  return approveMastermindPlanRecord(eventId, planId);
}

export async function fetchAllActivity(
  eventId?: number,
  agentName?: string
): Promise<AgentActivityItem[]> {
  return listActivity(eventId, agentName);
}

export async function fetchAllVerificationChecks(
  eventId?: number
): Promise<AttentionItem[]> {
  return listVerificationChecks(eventId);
}

export async function runEventVerification(
  eventId: number
): Promise<VerificationRunResponse> {
  return runVerificationRules(eventId);
}

export async function fetchChangeProposals(eventId: number): Promise<ChangeProposal[]> {
  return listChangeProposals(eventId);
}

export async function simulateChangeImpact(
  eventId: number,
  payload: ChangeSimulatePayload
): Promise<ChangeProposal> {
  return simulateChangeProposal(eventId, payload);
}

export async function approveChangeProposal(
  eventId: number,
  proposalId: number
): Promise<ChangeProposal> {
  return approveChangeProposalRecord(eventId, proposalId);
}

export async function deleteChangeProposal(
  eventId: number,
  proposalId: number
): Promise<void> {
  deleteChangeProposalRecord(eventId, proposalId);
}

export async function saveVenueLayout(
  eventId: number,
  layout: VenueLayout
): Promise<VenueLayout> {
  return saveVenueLayoutRecord(eventId, layout);
}

export async function resetVenueLayout(eventId: number): Promise<VenueLayout> {
  return resetVenueLayoutRecord(eventId);
}

export async function toggleWeatherAction(
  eventId: number,
  actionId: string
): Promise<WeatherContingency> {
  return toggleWeatherActionRecord(eventId, actionId);
}
