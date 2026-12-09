import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { AppointmentsService } from '../../services/appointments.service';
import {
  AppointmentListItem,
  appointmentStatusLabel,
  utcDayBoundsFromDate,
} from '../../models/appointment.models';
import { DEFAULT_PAGE_SIZE } from '../../models/pagination.models';
import { PaginationComponent } from '../../shared/pagination.component';

type FilterKey = 'upcoming' | 'today' | 'cancelled' | 'all' | 'day';

@Component({
  selector: 'app-appointment-list',
  standalone: true,
  imports: [RouterLink, DatePipe, FormsModule, PaginationComponent],
  templateUrl: './appointment-list.component.html',
  styleUrl: './appointment-list.component.scss',
})
export class AppointmentListComponent implements OnInit {
  private readonly api = inject(AppointmentsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<AppointmentListItem[]>([]);
  readonly searchQuery = signal('');
  readonly filter = signal<FilterKey>('upcoming');
  readonly dayFilterLabel = signal<string | null>(null);
  readonly page = signal(1);
  readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  readonly totalCount = signal(0);

  readonly filters: { key: Exclude<FilterKey, 'day'>; label: string; description: string }[] = [
    { key: 'upcoming', label: 'Upcoming', description: 'Scheduled — soonest first' },
    { key: 'today', label: 'Today', description: 'Local calendar day' },
    { key: 'cancelled', label: 'Cancelled', description: 'Cancelled appointments' },
    { key: 'all', label: 'All', description: 'Every appointment' },
  ];

  statusLabel = appointmentStatusLabel;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const day = params.get('day');
      if (day) {
        this.filter.set('day');
        this.dayFilterLabel.set(formatUtcDayLabel(day));
      } else if (this.filter() === 'day') {
        this.filter.set('upcoming');
        this.dayFilterLabel.set(null);
      }
      this.load();
    });
  }

  setFilter(key: Exclude<FilterKey, 'day'>): void {
    this.filter.set(key);
    this.dayFilterLabel.set(null);
    this.page.set(1);
    void this.router.navigate([], { queryParams: {}, queryParamsHandling: '' });
    this.load();
  }

  clearDayFilter(): void {
    this.setFilter('upcoming');
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const q = this.searchQuery().trim() || undefined;
    const page = this.page();
    const pageSize = this.pageSize();
    const f = this.filter();

    const options =
      f === 'upcoming'
        ? { q, upcoming: true, page, pageSize }
        : f === 'today'
          ? { q, ...localTodayBounds(), page, pageSize }
          : f === 'cancelled'
            ? { q, status: 'Cancelled' as const, page, pageSize }
            : f === 'day'
              ? this.dayListOptions(q, page, pageSize)
              : { q, page, pageSize };

    this.api.list(options).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.page.set(result.page);
        this.totalCount.set(result.totalCount);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message ?? 'Could not load appointments.');
        this.loading.set(false);
      },
    });
  }

  onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.page.set(1);
    this.load();
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.page.set(1);
    this.load();
  }

  private dayListOptions(q: string | undefined, page: number, pageSize: number) {
    const day = this.route.snapshot.queryParamMap.get('day');
    if (!day) {
      return { q, upcoming: true, page, pageSize };
    }
    const bounds = utcDayBoundsFromDate(day);
    return { q, ...bounds, page, pageSize };
  }
}

function localTodayBounds(): { from: string; to: string } {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

function formatUtcDayLabel(isoUtc: string): string {
  const d = new Date(isoUtc);
  return d.toLocaleDateString(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}