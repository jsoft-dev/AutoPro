import { Component, inject, signal, OnInit, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { JobsService } from '../../services/jobs.service';
import { VehiclesService } from '../../services/vehicles.service';
import { CustomersService } from '../../services/customers.service';
import { BusinessSettingsService } from '../../services/business-settings.service';
import {
  JobCreateVehicleContext,
  VehicleDetail,
  VehicleQrLookup,
} from '../../models/vehicle.models';
import { CustomerSearchItem } from '../../models/customer.models';
import { JobTypePrice } from '../../models/business-settings.models';
import { validateOdometerAgainstLast, WorkshopJobType } from '../../models/job.models';
import { platePairValidationMessage } from '../../core/plate-number';
import { VehicleSearchFieldComponent } from '../../shared/vehicle-search-field.component';
type VehicleStepMode = 'choose' | 'search' | 'register';
type RegisterStep = 'customer' | 'vehicle';

@Component({
  selector: 'app-job-create',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CurrencyPipe,
    DecimalPipe,
    VehicleSearchFieldComponent,
  ],
  templateUrl: './job-create.component.html',
  styleUrl: './job-create.component.scss',
})
export class JobCreateComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly jobsApi = inject(JobsService);
  private readonly vehiclesApi = inject(VehiclesService);
  private readonly customersApi = inject(CustomersService);
  private readonly settingsApi = inject(BusinessSettingsService);
  private readonly fb = inject(FormBuilder);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly pageError = signal<string | null>(null);
  readonly fieldError = signal<string | null>(null);

  readonly phase = signal<'vehicle' | 'job'>('vehicle');
  readonly vehicleStepMode = signal<VehicleStepMode>('choose');
  readonly registerStep = signal<RegisterStep>('customer');

  readonly vehicle = signal<JobCreateVehicleContext | null>(null);
  readonly jobTypePrices = signal<JobTypePrice[]>([]);

  readonly customerSearchResults = signal<CustomerSearchItem[]>([]);
  readonly selectedCustomer = signal<CustomerSearchItem | null>(null);
  readonly registering = signal(false);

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

  readonly vehicleRegForm = this.fb.nonNullable.group({
    platePrefix: [''],
    plateSuffix: [''],
    vin: [''],
    make: [''],
    model: [''],
    year: [''],
  });

  readonly jobForm = this.fb.nonNullable.group({
    jobType: ['Wash' as WorkshopJobType],
    jobTypeOtherDescription: [''],
    customServiceChargeLkr: [''],
    odometerReading: [''],
    notes: [''],
  });

  private readonly vehicleSearch = viewChild(VehicleSearchFieldComponent);

  ngOnInit(): void {
    this.settingsApi.getJobTypePrices().subscribe({
      next: (prices) => this.jobTypePrices.set(prices),
      error: () => this.jobTypePrices.set([]),
    });

    const vehicleId = this.route.snapshot.queryParamMap.get('vehicleId');
    if (vehicleId) {
      this.loadPresetVehicle(vehicleId);
    } else {
      this.loading.set(false);
    }
  }

  serviceChargeHint(jobType: WorkshopJobType): number | null {
    if (jobType === 'Other') return null;
    const row = this.jobTypePrices().find((p) => p.jobType === jobType);
    return row?.serviceChargeLkr ?? null;
  }

  setVehicleMode(mode: VehicleStepMode): void {
    this.vehicleStepMode.set(mode);
    this.pageError.set(null);
    this.fieldError.set(null);
    if (mode === 'register') {
      this.registerStep.set('customer');
      this.selectedCustomer.set(null);
      this.customerForm.reset();
      this.vehicleRegForm.reset();
    }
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
    this.customerForm.patchValue({
      fullName: row.fullName,
      phone: row.phone,
      email: '',
    });
    this.customerSearchResults.set([]);
    this.customerSearchControl.setValue('');
  }

  clearSelectedCustomer(): void {
    this.selectedCustomer.set(null);
    this.customerForm.reset();
  }

  continueFromCustomerStep(): void {
    this.fieldError.set(null);
    if (this.selectedCustomer()) {
      this.registerStep.set('vehicle');
      return;
    }
    const name = this.customerForm.controls.fullName.value.trim();
    const phone = this.customerForm.controls.phone.value.trim();
    if (!name || !phone) {
      this.fieldError.set('Enter customer name and phone, or pick an existing customer.');
      return;
    }
    this.registerStep.set('vehicle');
  }

  confirmSearchVehicle(): void {
    const picked = this.vehicleSearch()?.value();
    if (!picked) {
      this.fieldError.set('Select a vehicle from the search results.');
      return;
    }
    this.fieldError.set(null);
    this.vehiclesApi.getById(picked.id).subscribe({
      next: (detail) => this.applyVehicle(detail),
      error: (err: HttpErrorResponse) => {
        this.fieldError.set(err.error?.message ?? 'Could not load vehicle.');
      },
    });
  }

  submitRegistration(): void {
    const plateError = platePairValidationMessage(
      this.vehicleRegForm.controls.platePrefix.value,
      this.vehicleRegForm.controls.plateSuffix.value,
    );
    if (plateError) {
      this.fieldError.set(plateError);
      return;
    }

    this.fieldError.set(null);
    this.registering.set(true);

    const resolveCustomer$ = this.selectedCustomer()
      ? Promise.resolve(this.selectedCustomer()!)
      : this.resolveNewCustomer();

    resolveCustomer$
      .then((customer) => this.createVehicleForCustomer(customer.id))
      .then((lookup) => {
        this.applyVehicleLookup(lookup);
        this.registering.set(false);
      })
      .catch((err: HttpErrorResponse | Error) => {
        this.registering.set(false);
        const message =
          err instanceof HttpErrorResponse
            ? (err.error?.message ?? 'Registration failed.')
            : err.message;
        this.fieldError.set(message);
      });
  }

  backToVehicleStep(): void {
    this.phase.set('vehicle');
    this.vehicle.set(null);
    this.vehicleStepMode.set('choose');
  }

  submitJob(): void {
    const v = this.vehicle();
    if (!v) return;

    const jobType = this.jobForm.controls.jobType.value;
    const otherDesc = this.jobForm.controls.jobTypeOtherDescription.value.trim();
    const chargeText = this.jobForm.controls.customServiceChargeLkr.value.trim();
    const odoText = this.jobForm.controls.odometerReading.value.trim();
    const notes = this.jobForm.controls.notes.value.trim();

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

    let odometerReading: number | null = null;
    if (odoText) {
      const parsed = Number.parseInt(odoText, 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        this.fieldError.set('Enter a valid odometer reading.');
        return;
      }
      odometerReading = parsed;
      const odoError = validateOdometerAgainstLast(odometerReading, v.lastRecordedOdometerKm);
      if (odoError) {
        this.fieldError.set(odoError);
        return;
      }
    }

    this.fieldError.set(null);
    this.submitting.set(true);

    const customCharge =
      jobType === 'Other' ? Number(this.jobForm.controls.customServiceChargeLkr.value.trim()) : null;

    this.jobsApi
      .createWorkshopJob({
        vehicleId: v.id,
        jobType,
        jobTypeOtherDescription: jobType === 'Other' ? otherDesc : null,
        customServiceChargeLkr: customCharge,
        odometerReading,
        notes: notes || null,
      })
      .subscribe({
        next: (job) => {
          this.submitting.set(false);
          void this.router.navigate(['/jobs', job.id]);
        },
        error: (err: HttpErrorResponse) => {
          this.submitting.set(false);
          this.fieldError.set(err.error?.message ?? 'Could not create job.');
        },
      });
  }

  private loadPresetVehicle(id: string): void {
    this.vehiclesApi.getById(id).subscribe({
      next: (detail) => {
        this.applyVehicle(detail);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.pageError.set(err.error?.message ?? 'Could not load vehicle.');
        this.loading.set(false);
      },
    });
  }

  private applyVehicle(detail: VehicleDetail): void {
    this.vehicle.set({
      id: detail.id,
      plateNumber: detail.plateNumber,
      customerName: detail.customerName,
      customerPhone: detail.customerPhone,
      lastRecordedOdometerKm: detail.lastRecordedOdometerKm ?? null,
    });
    this.phase.set('job');
  }

  private applyVehicleLookup(lookup: VehicleQrLookup): void {
    this.vehicle.set({
      id: lookup.vehicleId,
      plateNumber: lookup.plateNumber,
      customerName: lookup.customerName,
      customerPhone: lookup.customerPhone,
      lastRecordedOdometerKm: lookup.lastRecordedOdometerKm,
    });
    this.phase.set('job');
  }

  private resolveNewCustomer(): Promise<CustomerSearchItem> {
    const email = this.customerForm.controls.email.value.trim();
    return new Promise((resolve, reject) => {
      this.customersApi
        .create({
          fullName: this.customerForm.controls.fullName.value.trim(),
          phone: this.customerForm.controls.phone.value.trim(),
          email: email || null,
        })
        .subscribe({
          next: (created) =>
            resolve({ id: created.id, fullName: created.fullName, phone: created.phone }),
          error: (err: HttpErrorResponse) => reject(err),
        });
    });
  }

  private createVehicleForCustomer(customerId: string): Promise<VehicleQrLookup> {
    const yearText = this.vehicleRegForm.controls.year.value.trim();
    const year = yearText ? Number.parseInt(yearText, 10) : null;
    return new Promise((resolve, reject) => {
      this.vehiclesApi
        .createForCustomer(customerId, {
          platePrefix: this.vehicleRegForm.controls.platePrefix.value.trim(),
          plateSuffix: this.vehicleRegForm.controls.plateSuffix.value.trim(),
          vin: this.vehicleRegForm.controls.vin.value.trim() || null,
          make: this.vehicleRegForm.controls.make.value.trim() || null,
          model: this.vehicleRegForm.controls.model.value.trim() || null,
          year: year != null && Number.isFinite(year) ? year : null,
        })
        .subscribe({
          next: () => {
            this.vehiclesApi
              .getByPlateParts(
                this.vehicleRegForm.controls.platePrefix.value,
                this.vehicleRegForm.controls.plateSuffix.value,
              )
              .subscribe({
                next: (lookup) => resolve(lookup),
                error: (err: HttpErrorResponse) => reject(err),
              });
          },
          error: (err: HttpErrorResponse) => reject(err),
        });
    });
  }
}