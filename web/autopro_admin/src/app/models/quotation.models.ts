import type { PurchaseSource, WorkshopJobType } from './job.models';

export interface QuotationListItem {
  id: string;
  quotationNumber: string;
  customerName: string;
  plateNumber: string | null;
  jobType: string;
  jobTypeLabel: string;
  totalLkr: number;
  createdAtUtc: string;
}

export interface QuotationLine {
  id: string;
  source: PurchaseSource;
  inventoryItemId: string | null;
  partNumber: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  vendorName: string | null;
  sortOrder: number;
}

export interface QuotationDetail {
  id: string;
  quotationNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleId: string | null;
  plateNumber: string | null;
  jobType: WorkshopJobType | null;
  jobTypeOtherDescription: string | null;
  jobTypeLabel: string;
  customServiceChargeLkr: number | null;
  serviceChargeLkr: number;
  notes: string | null;
  totalLkr: number;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  createdByDisplayName: string;
  lines: QuotationLine[];
}

export interface QuotationLineWritePayload {
  source: PurchaseSource;
  inventoryItemId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  vendorName: string | null;
}

export interface QuotationWritePayload {
  customerId: string;
  vehicleId: string | null;
  jobType: WorkshopJobType | null;
  jobTypeOtherDescription: string | null;
  customServiceChargeLkr: number | null;
  notes: string | null;
  lines: QuotationLineWritePayload[];
}

export function quotationLineTotal(line: Pick<QuotationLine, 'quantity' | 'unitPrice'>): number {
  return line.quantity * line.unitPrice;
}

export function quotationDraftTotal(
  serviceChargeLkr: number,
  lines: Pick<QuotationLine, 'quantity' | 'unitPrice'>[],
): number {
  return serviceChargeLkr + lines.reduce((sum, line) => sum + quotationLineTotal(line), 0);
}