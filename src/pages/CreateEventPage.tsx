import { useState, type FormEvent } from "react";
import { ArrowLeft, AlertCircle, CalendarPlus, Check, Loader2 } from "lucide-react";
import type { EventCreatePayload, EventDetail } from "../types/operations";
import { ApiError, createEvent } from "../lib/api";
import { formatINR } from "../lib/format";
import { Button } from "../components/ui/Button";

interface CreateEventPageProps {
  onBackToDashboard: () => void;
  onEventCreated: (created: EventDetail) => void;
}

const EVENT_TYPE_OPTIONS = [
  "College Fest Mainstage",
  "24-Hour Hackathon",
  "Technical Workshop",
  "Cultural Showcase",
  "Symposium / Seminar",
  "Sports & Esport Meet",
  "Other",
] as const;

interface FormState {
  name: string;
  event_type_select: string;
  event_type_custom: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  location: string;
  expected_attendees: string;
  venue_capacity: string;
  allocated_budget: string;
  special_requirements: string;
  additional_notes: string;
}

type FieldErrors = Partial<Record<keyof FormState | "event_type" | "general", string>>;

const INITIAL_FORM: FormState = {
  name: "",
  event_type_select: "College Fest Mainstage",
  event_type_custom: "",
  description: "",
  event_date: "",
  start_time: "09:00",
  end_time: "18:00",
  venue_name: "",
  location: "",
  expected_attendees: "",
  venue_capacity: "",
  allocated_budget: "",
  special_requirements: "",
  additional_notes: "",
};

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function CreateEventPage({
  onBackToDashboard,
  onEventCreated,
}: CreateEventPageProps) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resolvedEventType =
    form.event_type_select === "Other"
      ? form.event_type_custom.trim()
      : form.event_type_select;

  function validate(state: FormState): FieldErrors {
    const next: FieldErrors = {};

    if (state.name.trim().length < 2) {
      next.name = "Enter at least 2 characters.";
    }

    const typeVal =
      state.event_type_select === "Other"
        ? state.event_type_custom.trim()
        : state.event_type_select;
    if (typeVal.length < 2) {
      next.event_type_custom = "Specify an event type.";
    }

    if (!state.event_date) {
      next.event_date = "Date is required.";
    } else if (!isValidIsoDate(state.event_date)) {
      next.event_date = "Enter a valid date.";
    }

    if (!isValidTime(state.start_time)) {
      next.start_time = "Enter a valid start time.";
    }

    if (!isValidTime(state.end_time)) {
      next.end_time = "Enter a valid end time.";
    } else if (isValidTime(state.start_time) && state.end_time <= state.start_time) {
      next.end_time = "End time must be after start time.";
    }

    if (state.venue_name.trim().length < 2) {
      next.venue_name = "Venue name is required.";
    }

    if (state.location.trim().length < 2) {
      next.location = "Location is required.";
    }

    const attendeesNum = Number(state.expected_attendees);
    if (
      !state.expected_attendees.trim() ||
      !Number.isInteger(attendeesNum) ||
      attendeesNum < 1
    ) {
      next.expected_attendees = "Enter a whole number of at least 1.";
    }

    let capacityNum: number | null = null;
    if (state.venue_capacity.trim() !== "") {
      capacityNum = Number(state.venue_capacity);
      if (!Number.isInteger(capacityNum) || capacityNum < 1) {
        next.venue_capacity = "Enter a positive whole number.";
      } else if (
        Number.isInteger(attendeesNum) &&
        attendeesNum >= 1 &&
        attendeesNum > capacityNum
      ) {
        next.expected_attendees = `Attendance exceeds venue capacity (${capacityNum}).`;
      }
    }

    const budgetNum = Number(state.allocated_budget);
    if (
      !state.allocated_budget.trim() ||
      !Number.isFinite(budgetNum) ||
      !Number.isInteger(budgetNum) ||
      budgetNum <= 0
    ) {
      next.allocated_budget = "Enter a positive budget amount.";
    }

    return next;
  }

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    const updated = { ...form, [field]: value };
    setForm(updated);
    if (
      errors[field] ||
      (field === "start_time" && errors.end_time) ||
      (field === "venue_capacity" && errors.expected_attendees)
    ) {
      const rechecked = validate(updated);
      setErrors((prev) => ({
        ...prev,
        [field]: rechecked[field],
        ...(field === "start_time" ? { end_time: rechecked.end_time } : {}),
        ...(field === "venue_capacity"
          ? { expected_attendees: rechecked.expected_attendees }
          : {}),
      }));
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    setSubmitError(null);
    const validationErrors = validate(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setSubmitError("Review the highlighted fields before continuing.");
      return;
    }

    const payload: EventCreatePayload = {
      name: form.name.trim(),
      event_type: resolvedEventType,
      description: form.description.trim(),
      event_date: form.event_date,
      start_time: form.start_time,
      end_time: form.end_time,
      venue_name: form.venue_name.trim(),
      location: form.location.trim(),
      expected_attendees: Number(form.expected_attendees),
      venue_capacity:
        form.venue_capacity.trim() === "" ? null : Number(form.venue_capacity),
      allocated_budget: Number(form.allocated_budget),
      special_requirements: form.special_requirements.trim(),
      additional_notes: form.additional_notes.trim(),
    };

    setSubmitting(true);
    try {
      const created = await createEvent(payload);
      onEventCreated(created);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        const mapped: FieldErrors = {};
        for (const [key, msg] of Object.entries(err.fieldErrors)) {
          if (key === "allocated_budget") mapped.allocated_budget = msg;
          else if (key === "expected_attendees") mapped.expected_attendees = msg;
          else if (key === "venue_capacity") mapped.venue_capacity = msg;
          else if (key === "venue_name") mapped.venue_name = msg;
          else if (key === "location") mapped.location = msg;
          else if (key === "event_date") mapped.event_date = msg;
          else if (key === "start_time") mapped.start_time = msg;
          else if (key === "end_time") mapped.end_time = msg;
          else if (key === "name") mapped.name = msg;
          else if (key === "event_type") mapped.event_type_custom = msg;
        }
        if (Object.keys(mapped).length > 0) {
          setErrors((prev) => ({ ...prev, ...mapped }));
        }
      } else {
        setSubmitError(
          err instanceof Error ? err.message : "Failed to create event."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const parsedBudget = Number(form.allocated_budget);
  const parsedAttendees = Number(form.expected_attendees);
  const parsedCapacity = Number(form.venue_capacity);
  const showCapacityRatio =
    form.expected_attendees.trim() !== "" &&
    form.venue_capacity.trim() !== "" &&
    Number.isFinite(parsedAttendees) &&
    Number.isFinite(parsedCapacity) &&
    parsedCapacity > 0;
  const capacityRatio = showCapacityRatio
    ? Math.round((parsedAttendees / parsedCapacity) * 100)
    : 0;

  // Section completion feedback
  const sec1Complete =
    form.name.trim().length >= 2 &&
    isValidIsoDate(form.event_date) &&
    isValidTime(form.start_time) &&
    isValidTime(form.end_time) &&
    form.end_time > form.start_time &&
    form.venue_name.trim().length >= 2 &&
    form.location.trim().length >= 2;
  const sec2Complete =
    Number.isInteger(parsedAttendees) &&
    parsedAttendees >= 1 &&
    (form.venue_capacity.trim() === "" ||
      (Number.isInteger(parsedCapacity) && parsedAttendees <= parsedCapacity));
  const sec3Complete = Number.isInteger(parsedBudget) && parsedBudget > 0;

  const inputBase =
    "w-full bg-[#FAF9F5] border rounded-[7px] px-3.5 py-2.5 text-[13px] text-[#242722] placeholder:text-[#787C73] focus:outline-none focus:ring-2 focus:ring-[#242722]/10 transition-all";
  const inputStyle = (hasError: boolean) =>
    `${inputBase} ${
      hasError
        ? "border-[#D76543] focus:border-[#D76543] focus:ring-[#D76543]/15"
        : "border-[#DCD9D0] focus:border-[#242722]"
    }`;

  return (
    <div className="animate-panel space-y-8 max-w-4xl">
      {/* Header */}
      <header className="space-y-4 border-b border-[#DCD9D0] pb-5">
        <Button size="sm" variant="secondary" onClick={onBackToDashboard}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </Button>

        <h1 className="font-editorial text-[32px] sm:text-[36px] leading-[1.1] font-normal text-[#242722]">
          New Event
        </h1>
      </header>

      {submitError && (
        <div
          role="alert"
          className="animate-panel border border-[#D76543] bg-[#F7E8E3] rounded-[9px] px-4 py-3 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#D76543] shrink-0 mt-0.5" />
          <div className="text-[13px] text-[#242722]">
            <span className="font-medium">Cannot save event:</span> {submitError}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* Section 01: Event Information */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
          <div className="md:col-span-4 space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="font-editorial text-[20px] leading-7 font-medium text-[#242722]">
                Schedule &amp; Venue
              </h2>
              {sec1Complete && (
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#E9ECE4] text-[#4C5441]">
                  <Check className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-8 surface-card p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="event-name"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Event name <span className="text-[#D76543]">*</span>
                </label>
                <input
                  id="event-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="e.g., Horizon Tech Fest 2026"
                  aria-invalid={Boolean(errors.name)}
                  className={inputStyle(Boolean(errors.name))}
                />
                {errors.name && (
                  <p className="text-xs text-[#B5492B] mt-1.5">{errors.name}</p>
                )}
              </div>

              <div className={form.event_type_select === "Other" ? "" : "sm:col-span-2"}>
                <label
                  htmlFor="event-type"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Event type <span className="text-[#D76543]">*</span>
                </label>
                <select
                  id="event-type"
                  value={form.event_type_select}
                  onChange={(e) => updateField("event_type_select", e.target.value)}
                  className={inputStyle(false)}
                >
                  {EVENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {form.event_type_select === "Other" && (
                <div>
                  <label
                    htmlFor="event-type-custom"
                    className="block text-xs font-medium text-[#242722] mb-1.5"
                  >
                    Custom event type <span className="text-[#D76543]">*</span>
                  </label>
                  <input
                    id="event-type-custom"
                    type="text"
                    value={form.event_type_custom}
                    onChange={(e) => updateField("event_type_custom", e.target.value)}
                    placeholder="e.g., Alumni Gala Dinner"
                    aria-invalid={Boolean(errors.event_type_custom)}
                    className={inputStyle(Boolean(errors.event_type_custom))}
                  />
                  {errors.event_type_custom && (
                    <p className="text-xs text-[#B5492B] mt-1.5">
                      {errors.event_type_custom}
                    </p>
                  )}
                </div>
              )}

              <div className="sm:col-span-2">
                <label
                  htmlFor="event-description"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Event description
                </label>
                <textarea
                  id="event-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  placeholder="Brief overview of the event..."
                  className={inputStyle(false)}
                />
              </div>

              <div>
                <label
                  htmlFor="event-date"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Event date <span className="text-[#D76543]">*</span>
                </label>
                <input
                  id="event-date"
                  type="date"
                  value={form.event_date}
                  onChange={(e) => updateField("event_date", e.target.value)}
                  aria-invalid={Boolean(errors.event_date)}
                  className={`${inputStyle(Boolean(errors.event_date))} font-mono-num`}
                />
                {errors.event_date && (
                  <p className="text-xs text-[#B5492B] mt-1.5">{errors.event_date}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="start-time"
                    className="block text-xs font-medium text-[#242722] mb-1.5"
                  >
                    Start time <span className="text-[#D76543]">*</span>
                  </label>
                  <input
                    id="start-time"
                    type="time"
                    value={form.start_time}
                    onChange={(e) => updateField("start_time", e.target.value)}
                    aria-invalid={Boolean(errors.start_time)}
                    className={`${inputStyle(Boolean(errors.start_time))} font-mono-num`}
                  />
                  {errors.start_time && (
                    <p className="text-xs text-[#B5492B] mt-1.5">{errors.start_time}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="end-time"
                    className="block text-xs font-medium text-[#242722] mb-1.5"
                  >
                    End time <span className="text-[#D76543]">*</span>
                  </label>
                  <input
                    id="end-time"
                    type="time"
                    value={form.end_time}
                    onChange={(e) => updateField("end_time", e.target.value)}
                    aria-invalid={Boolean(errors.end_time)}
                    className={`${inputStyle(Boolean(errors.end_time))} font-mono-num`}
                  />
                  {errors.end_time && (
                    <p className="text-xs text-[#B5492B] mt-1.5">{errors.end_time}</p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="venue-name"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Venue name <span className="text-[#D76543]">*</span>
                </label>
                <input
                  id="venue-name"
                  type="text"
                  value={form.venue_name}
                  onChange={(e) => updateField("venue_name", e.target.value)}
                  placeholder="e.g., Main Auditorium"
                  aria-invalid={Boolean(errors.venue_name)}
                  className={inputStyle(Boolean(errors.venue_name))}
                />
                {errors.venue_name && (
                  <p className="text-xs text-[#B5492B] mt-1.5">{errors.venue_name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="venue-location"
                  className="block text-xs font-medium text-[#242722] mb-1.5"
                >
                  Venue location <span className="text-[#D76543]">*</span>
                </label>
                <input
                  id="venue-location"
                  type="text"
                  value={form.location}
                  onChange={(e) => updateField("location", e.target.value)}
                  placeholder="e.g., North Campus Academic Block"
                  aria-invalid={Boolean(errors.location)}
                  className={inputStyle(Boolean(errors.location))}
                />
                {errors.location && (
                  <p className="text-xs text-[#B5492B] mt-1.5">{errors.location}</p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 02: Attendance */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-[#DCD9D0] pt-8">
          <div className="md:col-span-4 space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="font-editorial text-[20px] leading-7 font-medium text-[#242722]">
                Attendance
              </h2>
              {sec2Complete && (
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#E9ECE4] text-[#4C5441]">
                  <Check className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-8 surface-card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="expected-attendees"
                className="block text-xs font-medium text-[#242722] mb-1.5"
              >
                Expected attendees <span className="text-[#D76543]">*</span>
              </label>
              <input
                id="expected-attendees"
                type="number"
                min={1}
                step={1}
                value={form.expected_attendees}
                onChange={(e) => updateField("expected_attendees", e.target.value)}
                placeholder="e.g., 350"
                aria-invalid={Boolean(errors.expected_attendees)}
                className={`${inputStyle(Boolean(errors.expected_attendees))} font-mono-num`}
              />
              {errors.expected_attendees && (
                <p className="text-xs text-[#B5492B] mt-1.5">
                  {errors.expected_attendees}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="venue-capacity"
                className="block text-xs font-medium text-[#242722] mb-1.5"
              >
                Venue capacity{" "}
                <span className="text-[#787C73] font-normal">(optional)</span>
              </label>
              <input
                id="venue-capacity"
                type="number"
                min={1}
                step={1}
                value={form.venue_capacity}
                onChange={(e) => updateField("venue_capacity", e.target.value)}
                placeholder="e.g., 450"
                aria-invalid={Boolean(errors.venue_capacity)}
                className={`${inputStyle(Boolean(errors.venue_capacity))} font-mono-num`}
              />
              {errors.venue_capacity ? (
                <p className="text-xs text-[#B5492B] mt-1.5">{errors.venue_capacity}</p>
              ) : showCapacityRatio ? (
                <div className="mt-2 space-y-1">
                  <p
                    className={`font-mono-num text-[11px] ${
                      capacityRatio > 100 ? "text-[#D76543]" : "text-[#565E4A]"
                    }`}
                  >
                    Occupancy: {capacityRatio}% ({parsedAttendees}/{parsedCapacity})
                  </p>
                  <div className="h-1 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        capacityRatio > 100 ? "bg-[#D76543]" : "bg-[#78816A]"
                      }`}
                      style={{ width: `${Math.min(capacityRatio, 100)}%` }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* Section 03: Financial Information */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-[#DCD9D0] pt-8">
          <div className="md:col-span-4 space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="font-editorial text-[20px] leading-7 font-medium text-[#242722]">
                Budget
              </h2>
              {sec3Complete && (
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#E9ECE4] text-[#4C5441]">
                  <Check className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-8 surface-card p-5">
            <div className="max-w-sm">
              <label
                htmlFor="allocated-budget"
                className="block text-xs font-medium text-[#242722] mb-1.5"
              >
                Total event budget (INR) <span className="text-[#D76543]">*</span>
              </label>
              <div className="relative">
                <span className="font-mono-num text-xs text-[#787C73] absolute left-3.5 top-1/2 -translate-y-1/2">
                  ₹
                </span>
                <input
                  id="allocated-budget"
                  type="number"
                  min={1}
                  step={1}
                  value={form.allocated_budget}
                  onChange={(e) => updateField("allocated_budget", e.target.value)}
                  placeholder="100000"
                  aria-invalid={Boolean(errors.allocated_budget)}
                  className={`${inputStyle(Boolean(errors.allocated_budget))} pl-7 font-mono-num`}
                />
              </div>
              {errors.allocated_budget ? (
                <p className="text-xs text-[#B5492B] mt-1.5">{errors.allocated_budget}</p>
              ) : (
                form.allocated_budget.trim() !== "" &&
                Number.isInteger(parsedBudget) &&
                parsedBudget > 0 && (
                  <p className="font-mono-num text-[11px] text-[#565E4A] mt-1.5">
                    {formatINR(parsedBudget)}
                  </p>
                )
              )}
            </div>
          </div>
        </section>

        {/* Section 04: Requirements */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-[#DCD9D0] pt-8">
          <div className="md:col-span-4 space-y-1">
            <h2 className="font-editorial text-[20px] leading-7 font-medium text-[#242722]">
              Requirements &amp; Notes
            </h2>
          </div>

          <div className="md:col-span-8 surface-card p-5 space-y-4">
            <div>
              <label
                htmlFor="special-requirements"
                className="block text-xs font-medium text-[#242722] mb-1.5"
              >
                Special requirements
              </label>
              <textarea
                id="special-requirements"
                rows={3}
                value={form.special_requirements}
                onChange={(e) => updateField("special_requirements", e.target.value)}
                placeholder="Power backup, permits, accessibility..."
                className={inputStyle(false)}
              />
            </div>

            <div>
              <label
                htmlFor="additional-notes"
                className="block text-xs font-medium text-[#242722] mb-1.5"
              >
                Additional notes
              </label>
              <textarea
                id="additional-notes"
                rows={2}
                value={form.additional_notes}
                onChange={(e) => updateField("additional_notes", e.target.value)}
                placeholder="Contacts, constraints, or vendor lead times..."
                className={inputStyle(false)}
              />
            </div>
          </div>
        </section>

        {/* Action Bar */}
        <div className="border-t border-[#DCD9D0] pt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={onBackToDashboard}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => {
                setForm(INITIAL_FORM);
                setErrors({});
                setSubmitError(null);
              }}
            >
              Reset Form
            </Button>
          </div>

          <Button type="submit" variant="accent" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CalendarPlus className="w-4 h-4" />
                Create Event
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
