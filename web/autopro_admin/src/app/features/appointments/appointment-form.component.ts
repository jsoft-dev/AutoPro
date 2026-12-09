import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { AppointmentsService } from '../../services/appointments.service';
import { CustomersService } from '../../services/customers.service';
import { BusinessSettingsService } from '../../services/business-settings.service';
import {
  CustomerSearchItem,
  CustomerVehicleSummary,
  customerVehicleSummary,
} from '../../models/customer.models';
import { JobTypePrice } from '../../models/business-settings.models';
import {
  AppointmentDetail,
  appointmentStatusLabel,
  datetimeLocalValueToUtcIso,
  utcIsoToDatetimeLocalValue,
} from '../../models/appointment.models';
import { WorkshopJobType } from '../../models/job.models';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';

@Component({
  selector: 'app-appointment-form',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe, DatePipe, ConfirmDialogComponent],
  templateUrl: './appointment-form.component.html',
  styleUrl: './appointment-form.component.scss',
})
export class AppointmentFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly appointmentsApi = inject(AppointmentsService);
  private readonly customersApi = inject(CustomersService);
  private readonly settingsApi = inject(BusinessSettingsService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly cancelling = signal(false);
  readonly deleting = signal(false);
  readonly pageError = signal<string | null>(null);
  readonly fieldError = signal<string | null>(null);
  readonly cancelConfirmOpen = signal(false);
  readonly deleteConfirmOpen = signal(false);

  readonly createMode = signal(false);
  readonly appointmentId = signal<string | null>(null);
  readonly savedDetail = signal<AppointmentDetail | null>(null);
  readonly isReadOnly = signal(false);

  readonly customerSearchResults = signal<CustomerSearchItem[]>([]);
  readonly selectedCustomer = signal<CustomerSearchItem | null>(null);
  readonly customerVehicles = signal<CustomerVehicleSummary[]>([]);
  readonly selectedVehicleId = signal<string | null>(null);
  readonly jobTypePrices = signal<JobTypePrice[]>([]);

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

  readonly scheduleForm = this.fb.nonNullable.group({
    scheduledStartLocal: [''],
    scheduledEndLocal: [''],
    jobType: ['' as WorkshopJobType | ''],
    jobTypeOtherDescription: [''],
    customServiceChargeLkr: [''],
    notes: [''],
  });

  statusLabel = appointmentStatusLabel;

  ngOnInit(): void {
    this.settingsApi.getJobTypePrices().subscribe({
      next: (prices) => this.jobTypePrices.set(prices),
      error: () => this.jobTypePrices.set([]),
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      this.loadRoute(id);
    });
  }

  serviceChargeHint(jobType: WorkshopJobType | ''): number | null {
    if (!jobType || jobType === 'Other') return null;
    const row = this.jobTypePrices().find((p) => p.jobType === jobType);
    return row?.serviceChargeLkr ?? null;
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
    if (this.isReadOnly()) return;
    this.selectedCustomer.set(null);
    this.customerVehicles.set([]);
    this.selectedVehicleId.set(null);
    this.customerForm.reset();
    this.customerSearchControl.setValue('');
  }

  onVehicleSelect(value: string): void {
    this.selectedVehicleId.set(value === '' ? null : value);
  }

  vehicleOptionLabel(vehicle: CustomerVehicleSummary): string {
    const summary = customerVehicleSummary(vehicle);
    return summary === '—' ? vehicle.plateNumber : `${vehicle.plateNumber} · ${summary}`;
  }

  save(): void {
    if (this.isReadOnly()) return;
    this.persistAppointment();
  }

  confirmCancel(): void {
    this.cancelConfirmOpen.set(true);
  }

  cancelAppointment(): void {
    const id = this.appointmentId();
    if (!id) return;
    this.cancelling.set(true);
    this.appointmentsApi.cancel(id).subscribe({
      next: (detail) => {
        this.cancelling.set(false);
        this.cancelConfirmOpen.set(false);
        this.applyDetail(detail);
      },
      error: (err: HttpErrorResponse) => {
        this.cancelling.set(false);
        this.fieldError.set(err.error?.message ?? 'Could not cancel appointment.');
        this.cancelConfirmOpen.set(false);
      },
    });
  }

  confirmDelete(): void {
    this.deleteConfirmOpen.set(true);
  }

  deleteAppointment(): void {
    const id = this.appointmentId();
    if (!id) return;
    this.deleting.set(true);
    this.appointmentsApi.delete(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteConfirmOpen.set(false);
        void this.router.navigate(['/appointments']);
      },
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.fieldError.set(err.error?.message ?? 'Could not delete appointment.');
        this.deleteConfirmOpen.set(false);
      },
    });
  }

  private loadRoute(id: string | null): void {
    this.pageError.set(null);
    if (!id || id === 'new') {
      this.createMode.set(true);
      this.appointmentId.set(null);
      this.savedDetail.set(null);
      this.isReadOnly.set(false);
      this.clearCustomer();
      this.scheduleForm.reset({
        scheduledStartLocal: '',
        scheduledEndLocal: '',
        jobType: '',
        jobTypeOtherDescription: '',
        customServiceChargeLkr: '',
        notes: '',
      });
      this.scheduleForm.enable();
      this.loading.set(false);
      return;
    }

    this.createMode.set(false);
    this.appointmentId.set(id);
    this.loading.set(true);
    this.appointmentsApi.getById(id).subscribe({
      next: (detail) => {
        this.applyDetail(detail);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(err.error?.message ?? 'Appointment not found.');
        this.loading.set(false);
      },
    });
  }

  private applyDetail(detail: AppointmentDetail): void {
    this.appointmentId.set(detail.id);
    this.savedDetail.set(detail);
    const readOnly = detail.status === 'Cancelled';
    this.isReadOnly.set(readOnly);
    this.selectedCustomer.set({
      id: detail.customerId,
      fullName: detail.customerName,
      phone: detail.customerPhone,
    });
    this.selectedVehicleId.set(detail.vehicleId);
    this.loadCustomerVehicles(detail.customerId);
    this.scheduleForm.patchValue({
      scheduledStartLocal: utcIsoToDatetimeLocalValue(detail.scheduledStartUtc),
      scheduledEndLocal: detail.scheduledEndUtc
        ? utcIsoToDatetimeLocalValue(detail.scheduledEndUtc)
        : '',
      jobType: detail.jobType ?? '',
      jobTypeOtherDescription: detail.jobTypeOtherDescription ?? '',
      customServiceChargeLkr:
        detail.customServiceChargeLkr != null ? String(detail.customServiceChargeLkr) : '',
      notes: detail.notes ?? '',
    });
    if (readOnly) {
      this.scheduleForm.disable();
    } else {
      this.scheduleForm.enable();
    }
  }

  private loadCustomerVehicles(customerId: string): void {
    this.customersApi.getById(customerId).subscribe({
      next: (c) => this.customerVehicles.set(c.vehicles),
      error: () => this.customerVehicles.set([]),
    });
  }

  private persistAppointment(): void {
    const startLocal = this.scheduleForm.controls.scheduledStartLocal.value.trim();
    if (!startLocal) {
      this.fieldError.set('Enter the appointment date and time.');
      return;
    }

    const jobType = this.resolvedJobType();
    const otherDesc = this.scheduleForm.controls.jobTypeOtherDescription.value.trim();
    const chargeText = this.scheduleForm.controls.customServiceChargeLkr.value.trim();
    const notes = this.scheduleForm.controls.notes.value.trim();

    if (jobType === 'Other') {
      if (!otherDesc) {
        this.fieldError.set('Describe the job type when Other is selected.');
        return;
      }
      if (!chargeText) {
        this.fieldError.set('Enter a service charge for this custom job type.');
        return;
      }
    }

    this.fieldError.set(null);
    this.saving.set(true);

    this.resolveCustomerForSave()
      .then((customer) => {
        const endLocal = this.scheduleForm.controls.scheduledEndLocal.value.trim();
        const payload = {
          customerId: customer.id,
          vehicleId: this.selectedVehicleId(),
          jobType,
          jobTypeOtherDescription: jobType === 'Other' ? otherDesc : null,
          customServiceChargeLkr:
            jobType === 'Other' ? Number(this.scheduleForm.controls.customServiceChargeLkr.value.trim()) : null,
          notes: notes || null,
          scheduledStartUtc: datetimeLocalValueToUtcIso(startLocal),
          scheduledEndUtc: endLocal ? datetimeLocalValueToUtcIso(endLocal) : null,
        };
        const id = this.appointmentId();
        const request$ = id
          ? this.appointmentsApi.update(id, payload)
          : this.appointmentsApi.create(payload);
        return new Promise<void>((resolve, reject) => {
          request$.subscribe({
            next: () => resolve(),
            error: (err: HttpErrorResponse) => reject(err),
          });
        });
      })
      .then(() => {
        this.saving.set(false);
        void this.router.navigate(['/appointments']);
      })
      .catch((err: HttpErrorResponse | Error) => {
        this.saving.set(false);
        if (err instanceof HttpErrorResponse) {
          this.fieldError.set(err.error?.message ?? 'Could not save appointment.');
        } else {
          this.fieldError.set(err.message);
        }
      });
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

  private resolvedJobType(): WorkshopJobType | null {
    const value = this.scheduleForm.controls.jobType.value;
    return value === '' ? null : value;
  }
}