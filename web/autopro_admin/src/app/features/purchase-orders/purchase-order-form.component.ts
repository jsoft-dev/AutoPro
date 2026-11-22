import { Component, HostListener, inject, signal, OnInit } from '@angular/core';
import { Observable } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { readApiError } from '../../core/read-api-error';
import { PurchaseOrdersService } from '../../services/purchase-orders.service';
import { SuppliersService } from '../../services/suppliers.service';
import { SupplierOption } from '../../models/supplier.models';
import { InventorySearchItem } from '../../models/inventory.models';
import {
  PurchaseOrderDetail,
  PurchaseOrderWritePayload,
  purchaseOrderStatusLabel,
} from '../../models/purchase-order.models';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { InventoryPartSearchFieldComponent } from '../../shared/inventory-part-search-field.component';

interface PoLineDraft {
  lineId?: string;
  inventoryItemId: string;
  partNumber: string;
  partName: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityRemaining: number;
  unitCost: number | null;
  notes: string;
}

@Component({
  selector: 'app-purchase-order-form',
  standalone: true,
  imports: [RouterLink, FormsModule, InventoryPartSearchFieldComponent, ConfirmDialogComponent],
  templateUrl: './purchase-order-form.component.html',
  styleUrl: './purchase-order-form.component.scss',
})
export class PurchaseOrderFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly poApi = inject(PurchaseOrdersService);
  private readonly suppliersApi = inject(SuppliersService);

  readonly createMode = signal(false);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly pageError = signal<string | null>(null);
  readonly poId = signal<string | null>(null);
  readonly status = signal<string>('Draft');
  readonly poNumber = signal('');
  readonly readOnly = signal(false);
  readonly saveMenuOpen = signal(false);
  readonly publishConfirmOpen = signal(false);

  readonly statusLabel = purchaseOrderStatusLabel;

  supplierOptions = signal<SupplierOption[]>([]);
  supplierId = '';
  notes = '';
  lines = signal<PoLineDraft[]>([]);
  partPick = signal<InventorySearchItem | null>(null);

  @HostListener('document:click')
  closeSaveMenu(): void {
    this.saveMenuOpen.set(false);
  }

  ngOnInit(): void {
    this.suppliersApi.options().subscribe({
      next: (opts) => this.supplierOptions.set(opts),
    });
    this.route.paramMap.subscribe((params) => this.load(params.get('id')));
  }

  private load(id: string | null): void {
    this.pageError.set(null);
    if (id === 'new' || !id) {
      this.createMode.set(true);
      this.poId.set(null);
      this.resetForm();
      this.loading.set(false);
      return;
    }
    this.createMode.set(false);
    this.poId.set(id);
    this.loading.set(true);
    this.poApi.getById(id).subscribe({
      next: (po) => {
        this.poNumber.set(po.poNumber);
        this.status.set(po.status);
        this.readOnly.set(po.status !== 'Draft');
        this.supplierId = po.supplierId;
        this.notes = po.notes ?? '';
        this.lines.set(
          po.lines.map((l) => ({
            lineId: l.id,
            inventoryItemId: l.inventoryItemId,
            partNumber: l.partNumber,
            partName: l.partName,
            quantityOrdered: l.quantityOrdered,
            quantityReceived: l.quantityReceived,
            quantityRemaining: l.quantityRemaining,
            unitCost: l.unitCost,
            notes: l.notes ?? '',
          })),
        );
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(err.error?.message ?? 'Purchase order not found.');
        this.loading.set(false);
      },
    });
  }

  private resetForm(): void {
    this.supplierId = '';
    this.notes = '';
    this.lines.set([]);
    this.status.set('Draft');
    this.readOnly.set(false);
  }

  addLineFromPicker(): void {
    const pick = this.partPick();
    if (!pick) return;
    if (this.lines().some((l) => l.inventoryItemId === pick.id)) {
      this.pageError.set('That part is already on this PO.');
      return;
    }
    this.lines.update((rows) => [
      ...rows,
      {
        inventoryItemId: pick.id,
        partNumber: pick.partNumber,
        partName: pick.name,
        quantityOrdered: 1,
        quantityReceived: 0,
        quantityRemaining: 0,
        unitCost: pick.unitPrice,
        notes: '',
      },
    ]);
    this.partPick.set(null);
    this.pageError.set(null);
  }

  removeLine(index: number): void {
    this.lines.update((rows) => rows.filter((_, i) => i !== index));
  }

  toggleSaveMenu(event: Event): void {
    event.stopPropagation();
    if (this.saving()) return;
    this.saveMenuOpen.update((open) => !open);
  }

  saveAsDraft(event?: Event): void {
    event?.preventDefault();
    if (this.readOnly() || this.saving()) return;
    this.saveMenuOpen.set(false);

    const validated = this.validateForm();
    if (!validated.ok) {
      this.pageError.set(validated.error);
      return;
    }

    this.saving.set(true);
    this.persistDraft(validated.payload).subscribe({
      next: () => {
        this.saving.set(false);
        void this.router.navigate(['/inventory/purchase-orders']);
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(readApiError(err, 'Could not save purchase order.'));
        this.saving.set(false);
      },
    });
  }

  saveAndSubmit(): void {
    if (this.readOnly() || this.saving()) return;
    this.saveMenuOpen.set(false);

    const validated = this.validateForm();
    if (!validated.ok) {
      this.pageError.set(validated.error);
      return;
    }

    this.publishConfirmOpen.set(true);
  }

  onPublishConfirmDismiss(): void {
    this.publishConfirmOpen.set(false);
  }

  onPublishConfirm(): void {
    this.publishConfirmOpen.set(false);
    const validated = this.validateForm();
    if (!validated.ok) {
      this.pageError.set(validated.error);
      return;
    }

    this.saving.set(true);
    this.persistDraft(validated.payload).subscribe({
      next: (po) => {
        this.poApi.publish(po.id).subscribe({
          next: () => {
            this.saving.set(false);
            void this.router.navigate(['/inventory/purchase-orders']);
          },
          error: (err: HttpErrorResponse) => {
            this.pageError.set(
              readApiError(err, 'Purchase order was saved as draft but could not be published.'),
            );
            this.saving.set(false);
            this.poId.set(po.id);
            this.createMode.set(false);
            void this.router.navigate(['/inventory/purchase-orders', po.id]);
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(readApiError(err, 'Could not save purchase order.'));
        this.saving.set(false);
      },
    });
  }

  publishConfirmSupplierName(): string {
    return this.supplierOptions().find((s) => s.id === this.supplierId)?.name ?? '—';
  }

  publishConfirmLineCount(): number {
    return this.lines().length;
  }

  publishConfirmTotalQty(): number {
    return this.lines().reduce((sum, l) => sum + Number(l.quantityOrdered), 0);
  }

  private validateForm(): { ok: true; payload: PurchaseOrderWritePayload } | { ok: false; error: string } {
    this.pageError.set(null);
    if (!this.supplierId) {
      return { ok: false, error: 'Select a supplier.' };
    }
    if (this.lines().length === 0) {
      return { ok: false, error: 'Add at least one line.' };
    }
    for (const line of this.lines()) {
      const qty = Number(line.quantityOrdered);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: 'Each line needs an ordered quantity greater than zero.' };
      }
    }
    return { ok: true, payload: this.buildPayload() };
  }

  private buildPayload(): PurchaseOrderWritePayload {
    return {
      supplierId: this.supplierId,
      notes: this.notes.trim() || null,
      lines: this.lines().map((l) => ({
        inventoryItemId: l.inventoryItemId,
        quantityOrdered: l.quantityOrdered,
        unitCost: l.unitCost,
        notes: l.notes.trim() || null,
      })),
    };
  }

  private persistDraft(payload: PurchaseOrderWritePayload): Observable<PurchaseOrderDetail> {
    const id = this.poId();
    return this.createMode() ? this.poApi.create(payload) : this.poApi.update(id!, payload);
  }
}