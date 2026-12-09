import type { WorkshopJobType } from './job.models';

export type AppointmentStatus = 'Scheduled' | 'Cancelled';

export interface AppointmentListItem {
  id: string;
  scheduledStartUtc: string;
  scheduledEndUtc: string | null;
  status: AppointmentStatus;
  customerName: string;
  customerPhone: string;
  plateNumber: string | null;
  jobType: string | null;
  jobTypeLabel: string;
  notes: string | null;
}

export interface AppointmentDetail {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleId: string | null;
  plateNumber: string | null;
  jobType: WorkshopJobType | null;
  jobTypeOtherDescription: string | null;
  jobTypeLabel: string;
  customServiceChargeLkr: number | null;
  notes: string | null;
  scheduledStartUtc: string;
  scheduledEndUtc: string | null;
  status: AppointmentStatus;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  createdByDisplayName: string;
  cancelledAtUtc: string | null;
  cancelledByDisplayName: string | null;
}

export interface AppointmentWritePayload {
  customerId: string;
  vehicleId: string | null;
  jobType: WorkshopJobType | null;
  jobTypeOtherDescription: string | null;
  customServiceChargeLkr: number | null;
  notes: string | null;
  scheduledStartUtc: string;
  scheduledEndUtc: string | null;
}

export function appointmentStatusLabel(status: AppointmentStatus): string {
  return status === 'Cancelled' ? 'Cancelled' : 'Scheduled';
}

/** `datetime-local` value in local time for a UTC ISO string. */
export function utcIsoToDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parse `datetime-local` as local time → UTC ISO. */
export function datetimeLocalValueToUtcIso(value: string): string {
  return new Date(value).toISOString();
}

export function utcMonthBounds(year: number, monthIndex: number): { from: string; to: string } {
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));
  return { from: start.toISOString(), to: end.toISOString() };
}

/** Matches job list UTC calendar day bounds. */
export function utcDayBoundsFromDate(isoUtc: string): { from: string; to: string } {
  const d = new Date(isoUtc);
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}