import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { AppointmentsService } from '../../services/appointments.service';
import { AppointmentListItem, utcMonthBounds } from '../../models/appointment.models';

interface CalendarCell {
  dateUtcIso: string;
  day: number;
  inMonth: boolean;
  count: number;
}

@Component({
  selector: 'app-appointment-calendar',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './appointment-calendar.component.html',
  styleUrl: './appointment-calendar.component.scss',
})
export class AppointmentCalendarComponent implements OnInit {
  private readonly api = inject(AppointmentsService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly viewYear = signal(new Date().getUTCFullYear());
  readonly viewMonth = signal(new Date().getUTCMonth());
  private readonly items = signal<AppointmentListItem[]>([]);

  readonly monthTitle = computed(() =>
    new Date(Date.UTC(this.viewYear(), this.viewMonth(), 1)).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }),
  );

  readonly cells = computed(() => this.buildCells(this.viewYear(), this.viewMonth(), this.items()));

  readonly weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  ngOnInit(): void {
    this.loadMonth();
  }

  prevMonth(): void {
    this.shiftMonth(-1);
  }

  nextMonth(): void {
    this.shiftMonth(1);
  }

  goToToday(): void {
    const now = new Date();
    this.viewYear.set(now.getUTCFullYear());
    this.viewMonth.set(now.getUTCMonth());
    this.loadMonth();
  }

  openDay(cell: CalendarCell): void {
    if (!cell.inMonth || cell.count === 0) return;
    void this.router.navigate(['/appointments'], {
      queryParams: { day: cell.dateUtcIso },
    });
  }

  private shiftMonth(delta: number): void {
    const d = new Date(Date.UTC(this.viewYear(), this.viewMonth() + delta, 1));
    this.viewYear.set(d.getUTCFullYear());
    this.viewMonth.set(d.getUTCMonth());
    this.loadMonth();
  }

  loadMonth(): void {
    this.loading.set(true);
    this.error.set(null);
    const { from, to } = utcMonthBounds(this.viewYear(), this.viewMonth());
    this.api.list({ from, to, status: 'Scheduled', page: 1, pageSize: 100 }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message ?? 'Could not load calendar.');
        this.loading.set(false);
      },
    });
  }

  private buildCells(year: number, month: number, rows: AppointmentListItem[]): CalendarCell[] {
    const counts = countByUtcDate(rows);
    const firstOfMonth = new Date(Date.UTC(year, month, 1));
    const startOffset = firstOfMonth.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: CalendarCell[] = [];

    for (let i = 0; i < startOffset; i++) {
      const d = new Date(Date.UTC(year, month, -(startOffset - 1 - i)));
      cells.push(this.makeCell(d, false, counts));
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(Date.UTC(year, month, day));
      cells.push(this.makeCell(d, true, counts));
    }
    while (cells.length % 7 !== 0) {
      const last = cells[cells.length - 1];
      const d = new Date(last.dateUtcIso);
      d.setUTCDate(d.getUTCDate() + 1);
      cells.push(this.makeCell(d, false, counts));
    }
    return cells;
  }

  private makeCell(
    date: Date,
    inMonth: boolean,
    counts: Map<string, number>,
  ): CalendarCell {
    const key = utcDateKey(date);
    return {
      dateUtcIso: date.toISOString(),
      day: date.getUTCDate(),
      inMonth,
      count: counts.get(key) ?? 0,
    };
  }
}

function countByUtcDate(rows: AppointmentListItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.status !== 'Scheduled') continue;
    const d = new Date(row.scheduledStartUtc);
    const key = utcDateKey(d);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function utcDateKey(d: Date): string {
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}