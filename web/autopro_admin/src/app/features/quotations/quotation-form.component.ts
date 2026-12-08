import { Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { QuotationsService } from '../../services/quotations.service';
import { CustomersService } from '../../services/customers.service';
import { BusinessSettingsService } from '../../services/business-settings.service';
import {
  CustomerSearchItem,
  CustomerVehicleSummary,
  customerVehicleSummary,
} from '../../models/customer.models';
import { JobTypePrice, OrganizationSettings, organizationDisplayName, organizationLogoSrc } from '../../models/business-settings.models';
import {
  QuotationDetail,
  QuotationLineWritePayload,
  quotationDraftTotal,
  quotationLineTotal,
} from '../../models/quotation.models';
import { PurchaseSource, WorkshopJobType } from '../../models/job.models';
import { InventorySearchItem } from '../../models/inventory.models';
import { InventoryPartSearchFieldComponent } from '../../shared/inventory-part-search-field.component';
import { FieldErrorsStore } from '../../shared/field-errors.store';
import { FieldErrorComponent } from '../../shared/field-error.component';
import { AuthService } from '../../core/auth.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';

interface LineDraft {
  key: string;
  source: PurchaseSource;
  inventoryItemId: string | null;
  partNumber: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  vendorName: string;
}

@Component({
  selector: 'app-quotation-form',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    InventoryPartSearchFieldComponent,
    FieldErrorComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './quotation-form.component.html',
  styleUrl: './quotation-form.component.scss',
})
export class QuotationFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly quotationsApi = inject(QuotationsService);
  private readonly customersApi = inject(CustomersService);
  private readonly settingsApi = inject(BusinessSettingsService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  private readonly dirtyTick = signal(0);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly pageError = signal<string | null>(null);
  readonly fieldError = signal<string | null>(null);
  readonly deleteConfirmOpen = signal(false);

  readonly createMode = signal(false);
  readonly quotationId = signal<string | null>(null);
  readonly quotationNumber = signal('');
  readonly savedDetail = signal<QuotationDetail | null>(null);
  readonly showPrint = signal(false);
  readonly creatingCustomer = signal(false);
  readonly organization = signal<OrganizationSettings | null>(null);

  readonly customerSearchResults = signal<CustomerSearchItem[]>([]);
  readonly selectedCustomer = signal<CustomerSearchItem | null>(null);
  readonly customerVehicles = signal<CustomerVehicleSummary[]>([]);
  readonly selectedVehicleId = signal<string | null>(null);
  readonly jobTypePrices = signal<JobTypePrice[]>([]);
  readonly lineDrafts = signal<LineDraft[]>([]);
  readonly showAddLine = signal(false);
  readonly lineErrors = new FieldErrorsStore();

  readonly jobTypes: { value: WorkshopJobType; label: string }[] = [
    { value: 'Wash', label: 'Wash' },
    { value: 'FullService', label: 'Full service' },
    { value: 'Repair', label: 'Repair' },
    { value: 'Other', label: 'Other' },
  ];

  readonly customerSearchControl = this.fb.nonNullable.control('');

  readonly customerForm = this.fb.nonNullable.group({
    fullName: [''],
    phone: [''],
    email: [''],
  });

  readonly headerForm = this.fb.nonNullable.group({
    jobType: ['' as WorkshopJobType | ''],
    jobTypeOtherDescription: [''],
    customServiceChargeLkr: [''],
    notes: [''],
  });

  readonly lineForm = this.fb.nonNullable.group({
    source: ['Inventory' as PurchaseSource],
    description: [''],
    quantity: [1],
    unitPrice: [0],
    vendorName: [''],
  });

  private readonly linePartSearch = viewChild(InventoryPartSearchFieldComponent);

  readonly quotationLineTotal = quotationLineTotal;

  readonly hasUnsavedChanges = computed(() => {
    this.dirtyTick();
    this.selectedCustomer();
    this.selectedVehicleId();
    this.lineDrafts();
    const saved = this.savedDetail();
    if (!saved) {
      return true;
    }
    return this.formDiffersFromSaved(saved);
  });

  readonly showSaveActions = computed(() => this.hasUnsavedChanges());

  readonly showPrintOnlyActions = computed(
    () => this.savedDetail() !== null && !this.hasUnsavedChanges(),
  );

  ngOnInit(): void {
    this.headerForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dirtyTick.update((n) => n + 1);
    });
    this.customerForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dirtyTick.update((n) => n + 1);
    });
    this.settingsApi.getJobTypePrices().subscribe({
      next: (prices) => this.jobTypePrices.set(prices),
      error: () => this.jobTypePrices.set([]),
    });
    this.settingsApi.getOrganization().subscribe({
      next: (settings) => this.organization.set(settings),
      error: () => this.organization.set(null),
    });

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.loadRoute(id);
    });
  }

  serviceChargeHint(jobType: WorkshopJobType | ''): number | null {
    if (!jobType || jobType === 'Other') return null;
    const row = this.jobTypePrices().find((p) => p.jobType === jobType);
    return row?.serviceChargeLkr ?? null;
  }

  estimatedServiceCharge(): number {
    const jobType = this.headerForm.controls.jobType.value;
    if (!jobType) return 0;
    if (jobType === 'Other') {
      const text = this.headerForm.controls.customServiceChargeLkr.value.trim();
      const parsed = Number(text);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    return this.serviceChargeHint(jobType) ?? 0;
  }

  draftTotal(): number {
    return quotationDraftTotal(
      this.savedDetail()?.serviceChargeLkr ?? this.estimatedServiceCharge(),
      this.lineDrafts(),
    );
  }

  printTotal(): number {
    const detail = this.savedDetail();
    if (detail) return detail.totalLkr;
    return this.draftTotal();
  }

  printServiceCharge(): number {
    return this.savedDetail()?.serviceChargeLkr ?? this.estimatedServiceCharge();
  }

  onCustomerSearchInput(value: string): void {
    this.customerSearchControl.setValue(value, { emitEvent: false });
    const term = value.trim();
    if (term.length < 2) {
      this.customerSearchResults.set([]);
      return;
    }
    this.customersApi.search(term).subscribe({
      next: (rows) => this.customerSearchResults.set(rows),
      error: () => this.customerSearchResults.set([]),
    });
  }

  pickCustomer(row: CustomerSearchItem): void {
    this.selectedCustomer.set(row);
    this.customerSearchResults.set([]);
    this.customerSearchControl.setValue('');
    this.customerForm.reset();
    this.selectedVehicleId.set(null);
    this.loadCustomerVehicles(row.id);
  }

  clearCustomer(): void {
    this.selectedCustomer.set(null);
    this.customerVehicles.set([]);
    this.selectedVehicleId.set(null);
    this.customerForm.reset();
    this.customerSearchControl.setValue('');
  }

  onVehicleSelect(value: string): void {
    this.selectedVehicleId.set(value === '' ? null : value);
    this.dirtyTick.update((n) => n + 1);
  }

  vehicleOptionLabel(vehicle: CustomerVehicleSummary): string {
    const summary = customerVehicleSummary(vehicle);
    return summary === '—' ? vehicle.plateNumber : `${vehicle.plateNumber} · ${summary}`;
  }

  openAddLine(): void {
    this.lineErrors.clear();
    this.lineForm.reset({
      source: 'Inventory',
      description: '',
      quantity: 1,
      unitPrice: 0,
      vendorName: '',
    });
    this.showAddLine.set(true);
    setTimeout(() => this.linePartSearch()?.openPanel(), 0);
  }

  cancelAddLine(): void {
    this.showAddLine.set(false);
    this.lineErrors.clear();
  }

  onLineSourceChange(source: PurchaseSource): void {
    this.lineForm.controls.source.setValue(source);
    this.lineErrors.clear();
    if (source === 'Inventory') {
      setTimeout(() => this.linePartSearch()?.openPanel(), 0);
    }
  }

  onInventoryPartPicked(part: InventorySearchItem | null): void {
    if (!part) return;
    this.appendLine({
      key: crypto.randomUUID(),
      source: 'Inventory',
      inventoryItemId: part.id,
      partNumber: part.partNumber,
      description: part.name,
      quantity: 1,
      unitPrice: part.unitPrice,
      vendorName: '',
    });
    this.showAddLine.set(false);
  }

  addExternalLine(): void {
    const raw = this.lineForm.getRawValue();
    this.lineErrors.clear('description', 'quantity', 'unitPrice', 'vendor');

    const description = raw.description.trim();
    const vendorName = raw.vendorName.trim();
    if (!description) {
      this.lineErrors.set('description', 'Enter an item description for this line.');
      return;
    }
    if (raw.quantity <= 0) {
      this.lineErrors.set('quantity', 'Quantity must be greater than zero.');
      return;
    }
    if (raw.unitPrice < 0) {
      this.lineErrors.set('unitPrice', 'Unit price cannot be negative.');
      return;
    }
    if (!vendorName) {
      this.lineErrors.set('vendor', 'Vendor name is required for external items.');
      return;
    }

    this.appendLine({
      key: crypto.randomUUID(),
      source: 'ExternalVendor',
      inventoryItemId: null,
      partNumber: null,
      description,
      quantity: raw.quantity,
      unitPrice: raw.unitPrice,
      vendorName,
    });
    this.showAddLine.set(false);
  }

  removeLine(key: string): void {
    this.lineDrafts.update((rows) => rows.filter((r) => r.key !== key));
  }

  save(): void {
    this.persistQuotation(false);
  }

  saveAndPrint(): void {
    this.persistQuotation(true);
  }

  private persistQuotation(printAfterSave: boolean): void {
    const jobType = this.resolvedJobType();
    const otherDesc = this.headerForm.controls.jobTypeOtherDescription.value.trim();
    const chargeText = this.headerForm.controls.customServiceChargeLkr.value.trim();
    const notes = this.headerForm.controls.notes.value.trim();

    if (jobType === 'Other') {
      if (!otherDesc) {
        this.fieldError.set('Describe the job type when Other is selected.');
        return;
      }
      if (!chargeText) {
        this.fieldError.set('Enter a service charge for this custom job type.');
        return;
      }
      const charge = Number(chargeText);
      if (!Number.isFinite(charge) || charge < 0) {
        this.fieldError.set('Enter a valid service charge (0 or more).');
        return;
      }
    }

    this.fieldError.set(null);
    this.saving.set(true);

    this.resolveCustomerForSave()
      .then((customer) => {
        const payload = this.buildPayload(customer.id, jobType, otherDesc, chargeText, notes);
        const id = this.quotationId();
        const request$ = id
          ? this.quotationsApi.update(id, payload)
          : this.quotationsApi.create(payload);
        return new Promise<QuotationDetail>((resolve, reject) => {
          request$.subscribe({
            next: (detail) => resolve(detail),
            error: (err: HttpErrorResponse) => reject(err),
          });
        });
      })
      .then((detail) => {
        this.saving.set(false);
        this.creatingCustomer.set(false);
        if (printAfterSave) {
          this.applyDetail(detail);
          this.printThenNavigateToQuotations();
        } else {
          void this.router.navigate(['/quotations']);
        }
      })
      .catch((err: HttpErrorResponse | Error) => {
        this.saving.set(false);
        this.creatingCustomer.set(false);
        if (err instanceof HttpErrorResponse) {
          this.fieldError.set(err.error?.message ?? 'Could not save quotation.');
        } else {
          this.fieldError.set(err.message);
        }
      });
  }

  printQuotation(): void {
    if (!this.savedDetail()) {
      this.fieldError.set('Save the quotation before printing.');
      return;
    }
    this.triggerPrint();
  }

  private triggerPrint(): void {
    this.showPrint.set(true);
    setTimeout(() => window.print(), 150);
  }

  private printThenNavigateToQuotations(): void {
    this.showPrint.set(true);
    const goToList = () => {
      void this.router.navigate(['/quotations']);
    };
    const onAfterPrint = () => {
      window.removeEventListener('afterprint', onAfterPrint);
      goToList();
    };
    window.addEventListener('afterprint', onAfterPrint);
    setTimeout(() => window.print(), 150);
  }

  confirmDelete(): void {
    this.deleteConfirmOpen.set(true);
  }

  deleteQuotation(): void {
    const id = this.quotationId();
    if (!id) return;
    this.deleting.set(true);
    this.quotationsApi.delete(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteConfirmOpen.set(false);
        void this.router.navigate(['/quotations']);
      },
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.fieldError.set(err.error?.message ?? 'Could not delete quotation.');
        this.deleteConfirmOpen.set(false);
      },
    });
  }

  preparedByName(): string {
    return this.savedDetail()?.createdByDisplayName ?? this.auth.displayName();
  }

  billDateUtc(): string {
    return this.savedDetail()?.updatedAtUtc ?? this.savedDetail()?.createdAtUtc ?? new Date().toISOString();
  }

  organizationName(): string {
    return organizationDisplayName(this.organization());
  }

  organizationTagline(): string | null {
    const tagline = this.organization()?.tagline?.trim();
    return tagline ? tagline : null;
  }

  organizationLogoUrl(): string | null {
    return organizationLogoSrc(this.organization());
  }

  organizationNeedsSetup(): boolean {
    return !this.organization()?.organizationName?.trim();
  }

  printLines(): LineDraft[] {
    return this.lineDrafts();
  }

  private loadRoute(id: string | null): void {
    this.pageError.set(null);
    if (!id || id === 'new') {
      this.createMode.set(true);
      this.quotationId.set(null);
      this.quotationNumber.set('');
      this.savedDetail.set(null);
      this.clearCustomer();
      this.lineDrafts.set([]);
      this.headerForm.reset({
        jobType: '',
        jobTypeOtherDescription: '',
        customServiceChargeLkr: '',
        notes: '',
      });
      this.loading.set(false);
      return;
    }

    this.createMode.set(false);
    this.quotationId.set(id);
    this.loading.set(true);
    this.quotationsApi.getById(id).subscribe({
      next: (detail) => {
        this.applyDetail(detail);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(err.error?.message ?? 'Quotation not found.');
        this.loading.set(false);
      },
    });
  }

  private applyDetail(detail: QuotationDetail): void {
    this.quotationId.set(detail.id);
    this.quotationNumber.set(detail.quotationNumber);
    this.savedDetail.set(detail);
    this.selectedCustomer.set({
      id: detail.customerId,
      fullName: detail.customerName,
      phone: detail.customerPhone,
    });
    this.selectedVehicleId.set(detail.vehicleId);
    this.loadCustomerVehicles(detail.customerId);
    this.headerForm.patchValue({
      jobType: detail.jobType ?? '',
      jobTypeOtherDescription: detail.jobTypeOtherDescription ?? '',
      customServiceChargeLkr:
        detail.customServiceChargeLkr != null ? String(detail.customServiceChargeLkr) : '',
      notes: detail.notes ?? '',
    });
    this.lineDrafts.set(
      detail.lines.map((line) => ({
        key: line.id,
        source: line.source,
        inventoryItemId: line.inventoryItemId,
        partNumber: line.partNumber,
        description: line.description,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        vendorName: line.vendorName ?? '',
      })),
    );
  }

  private loadCustomerVehicles(customerId: string): void {
    this.customersApi.getById(customerId).subscribe({
      next: (detail) => this.customerVehicles.set(detail.vehicles),
      error: () => this.customerVehicles.set([]),
    });
  }

  private appendLine(line: LineDraft): void {
    this.lineDrafts.update((rows) => [...rows, line]);
  }

  private resolveCustomerForSave(): Promise<CustomerSearchItem> {
    const selected = this.selectedCustomer();
    if (selected) {
      return Promise.resolve(selected);
    }

    const name = this.customerForm.controls.fullName.value.trim();
    const phone = this.customerForm.controls.phone.value.trim();
    if (!name || !phone) {
      return Promise.reject(
        new Error('Select an existing customer or enter name and phone to create one.'),
      );
    }

    const email = this.customerForm.controls.email.value.trim();
    this.creatingCustomer.set(true);
    return new Promise((resolve, reject) => {
      this.customersApi
        .create({
          fullName: name,
          phone,
          email: email || null,
        })
        .subscribe({
          next: (created) => {
            const item: CustomerSearchItem = {
              id: created.id,
              fullName: created.fullName,
              phone: created.phone,
            };
            this.selectedCustomer.set(item);
            this.customerForm.reset();
            this.loadCustomerVehicles(created.id);
            resolve(item);
          },
          error: (err: HttpErrorResponse) => reject(err),
        });
    });
  }

  private formDiffersFromSaved(saved: QuotationDetail): boolean {
    const customer = this.selectedCustomer();
    if (!customer || customer.id !== saved.customerId) {
      return true;
    }
    if (this.selectedVehicleId() !== saved.vehicleId) {
      return true;
    }

    const jobType = this.resolvedJobType();
    const otherDesc = this.headerForm.controls.jobTypeOtherDescription.value.trim();
    const chargeText = this.headerForm.controls.customServiceChargeLkr.value.trim();
    const notes = this.headerForm.controls.notes.value.trim();

    if (jobType !== saved.jobType) {
      return true;
    }
    if (jobType === 'Other') {
      if (otherDesc !== (saved.jobTypeOtherDescription ?? '').trim()) {
        return true;
      }
      const charge = chargeText === '' ? null : Number(chargeText);
      if (charge !== saved.customServiceChargeLkr) {
        return true;
      }
    }
    if ((notes || null) !== (saved.notes?.trim() || null)) {
      return true;
    }

    return !this.linesMatchSaved(saved);
  }

  private linesMatchSaved(saved: QuotationDetail): boolean {
    const current = this.buildLinePayloadsFromDrafts();
    const savedLines = [...saved.lines]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((line) => this.lineToWritePayload(line));

    if (current.length !== savedLines.length) {
      return false;
    }
    return current.every((line, index) => this.linePayloadsEqual(line, savedLines[index]));
  }

  private buildLinePayloadsFromDrafts(): QuotationLineWritePayload[] {
    return this.lineDrafts().map((line) => ({
      source: line.source,
      inventoryItemId: line.inventoryItemId,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      vendorName: line.source === 'ExternalVendor' ? line.vendorName || null : null,
    }));
  }

  private lineToWritePayload(line: QuotationDetail['lines'][number]): QuotationLineWritePayload {
    return {
      source: line.source,
      inventoryItemId: line.inventoryItemId,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      vendorName: line.source === 'ExternalVendor' ? line.vendorName ?? null : null,
    };
  }

  private linePayloadsEqual(a: QuotationLineWritePayload, b: QuotationLineWritePayload): boolean {
    return (
      a.source === b.source &&
      a.inventoryItemId === b.inventoryItemId &&
      a.description === b.description &&
      a.quantity === b.quantity &&
      a.unitPrice === b.unitPrice &&
      (a.vendorName ?? null) === (b.vendorName ?? null)
    );
  }

  private resolvedJobType(): WorkshopJobType | null {
    const value = this.headerForm.controls.jobType.value;
    return value === '' ? null : value;
  }

  private buildPayload(
    customerId: string,
    jobType: WorkshopJobType | null,
    otherDesc: string,
    chargeText: string,
    notes: string,
  ) {
    const customCharge =
      jobType === 'Other' ? Number(this.headerForm.controls.customServiceChargeLkr.value.trim()) : null;

    const lines = this.buildLinePayloadsFromDrafts();

    return {
      customerId,
      vehicleId: this.selectedVehicleId(),
      jobType,
      jobTypeOtherDescription: jobType === 'Other' ? otherDesc : null,
      customServiceChargeLkr: customCharge,
      notes: notes || null,
      lines,
    };
  }
}