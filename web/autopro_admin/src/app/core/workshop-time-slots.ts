export const DEFAULT_WORKSHOP_HOURS: WorkshopHours = { startLocal: '08:00', endLocal: '18:00' };

export const SLOT_STEP_MINUTES = 15;

export interface WorkshopHours {
  startLocal: string;
  endLocal: string;
}

export interface TimeSlotOption {
  value: string;
  label: string;
}

export function normalizeTimeValue(raw: string): string {
  return raw.trim().slice(0, 5);
}

export function organizationToWorkshopHours(
  settings: { workshopDayStartLocal?: string; workshopDayEndLocal?: string } | null,
): WorkshopHours {
  if (!settings?.workshopDayStartLocal || !settings?.workshopDayEndLocal) {
    return { ...DEFAULT_WORKSHOP_HOURS };
  }
  return {
    startLocal: normalizeTimeValue(settings.workshopDayStartLocal),
    endLocal: normalizeTimeValue(settings.workshopDayEndLocal),
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const normalized = normalizeTimeValue(hhmm);
  const [h, m] = normalized.split(':').map((part) => Number(part));
  return h * 60 + m;
}

/** Mirrors `OrganizationWorkshopHoursValidator` for client-side business settings save. */
export function validateWorkshopHours(startLocal: string, endLocal: string): string | null {
  const start = parseTimeToMinutes(startLocal);
  const end = parseTimeToMinutes(endLocal);
  if (start >= end) {
    return 'Workshop closing time must be after opening time.';
  }
  if (end - start < SLOT_STEP_MINUTES) {
    return 'Workshop hours must allow at least one 15-minute appointment slot.';
  }
  return null;
}

export function minutesToTimeValue(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatSlotLabel(hhmm: string): string {
  const normalized = normalizeTimeValue(hhmm);
  const [h, m] = normalized.split(':').map((part) => Number(part));
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function buildSlotsFromRange(startMinutes: number, endMinutes: number): TimeSlotOption[] {
  const slots: TimeSlotOption[] = [];
  for (let m = startMinutes; m <= endMinutes; m += SLOT_STEP_MINUTES) {
    const value = minutesToTimeValue(m);
    slots.push({ value, label: formatSlotLabel(value) });
  }
  return slots;
}

export function buildStartSlots(hours: WorkshopHours): TimeSlotOption[] {
  const open = parseTimeToMinutes(hours.startLocal);
  const close = parseTimeToMinutes(hours.endLocal);
  const lastStart = close - SLOT_STEP_MINUTES;
  if (lastStart < open) {
    return [];
  }
  return buildSlotsFromRange(open, lastStart);
}

export function buildEndSlots(hours: WorkshopHours): TimeSlotOption[] {
  const open = parseTimeToMinutes(hours.startLocal);
  const close = parseTimeToMinutes(hours.endLocal);
  const firstEnd = open + SLOT_STEP_MINUTES;
  if (firstEnd > close) {
    return [];
  }
  return buildSlotsFromRange(firstEnd, close);
}

export function ceilToNextSlot(
  now: Date,
  stepMinutes: number = SLOT_STEP_MINUTES,
): { hours: number; minutes: number } {
  const total = now.getHours() * 60 + now.getMinutes();
  const remainder = total % stepMinutes;
  const ceiled = remainder === 0 ? total : total + (stepMinutes - remainder);
  return { hours: Math.floor(ceiled / 60), minutes: ceiled % 60 };
}

export function localDateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDaysToDateInput(dateInput: string, days: number): string {
  const d = new Date(`${dateInput}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDateInputValue(d);
}

function localDateTime(date: string, slot: string): Date {
  return new Date(`${date}T${normalizeTimeValue(slot)}:00`);
}

export function defaultAppointmentStart(
  hours: WorkshopHours,
  now: Date = new Date(),
): { date: string; slot: string } {
  const open = parseTimeToMinutes(hours.startLocal);
  const close = parseTimeToMinutes(hours.endLocal);
  const lastStart = close - SLOT_STEP_MINUTES;
  const today = localDateInputValue(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  if (nowMinutes > lastStart) {
    return {
      date: addDaysToDateInput(today, 1),
      slot: minutesToTimeValue(open),
    };
  }

  const ceiled = ceilToNextSlot(now);
  let slotMinutes = ceiled.hours * 60 + ceiled.minutes;
  if (slotMinutes < open) {
    slotMinutes = open;
  }
  if (slotMinutes > lastStart) {
    return {
      date: addDaysToDateInput(today, 1),
      slot: minutesToTimeValue(open),
    };
  }

  return {
    date: today,
    slot: minutesToTimeValue(slotMinutes),
  };
}

export function localDateAndSlotToUtcIso(date: string, slot: string): string {
  return localDateTime(date, slot).toISOString();
}

export function utcIsoToLocalDateAndSlot(iso: string): { date: string; slot: string } {
  const d = new Date(iso);
  const flooredMinutes = Math.floor(d.getMinutes() / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
  const slot = minutesToTimeValue(d.getHours() * 60 + flooredMinutes);
  return { date: localDateInputValue(d), slot };
}

export function ensureSlotInOptions(slot: string, options: TimeSlotOption[]): TimeSlotOption[] {
  const normalized = normalizeTimeValue(slot);
  if (options.some((o) => o.value === normalized)) {
    return options;
  }
  return [{ value: normalized, label: formatSlotLabel(normalized) }, ...options];
}

export function endSlotsAfterStart(
  startDate: string,
  startSlot: string,
  endSlotOptions: TimeSlotOption[],
): TimeSlotOption[] {
  const start = localDateTime(startDate, startSlot).getTime();
  return endSlotOptions.filter((option) => localDateTime(startDate, option.value).getTime() > start);
}

export function combinedEndAfterStart(
  startDate: string,
  startSlot: string,
  endDate: string,
  endSlot: string,
): boolean {
  const start = localDateTime(startDate, startSlot).getTime();
  const end = localDateTime(endDate, endSlot).getTime();
  return end > start;
}