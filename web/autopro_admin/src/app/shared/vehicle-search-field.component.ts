import {
  Component,
  ElementRef,
  HostListener,
  inject,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  Subject,
  switchMap,
} from 'rxjs';

import { VehicleListItem } from '../models/vehicle.models';
import { VehiclesService } from '../services/vehicles.service';

@Component({
  selector: 'app-vehicle-search-field',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './vehicle-search-field.component.html',
  styleUrl: './vehicle-search-field.component.scss',
})
export class VehicleSearchFieldComponent {
  private readonly vehiclesApi = inject(VehiclesService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly value = model<VehicleListItem | null>(null);

  readonly open = signal(false);
  readonly panelQuery = signal('');
  readonly items = signal<VehicleListItem[]>([]);
  readonly loading = signal(false);
  readonly listError = signal<string | null>(null);

  private readonly query$ = new Subject<string>();

  readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  constructor() {
    this.query$
      .pipe(
        debounceTime(280),
        distinctUntilChanged(),
        switchMap((query) => {
          const term = query.trim();
          if (term.length < 2) {
            return of({ items: [] as VehicleListItem[], failed: false as const });
          }
          this.loading.set(true);
          this.listError.set(null);
          return this.vehiclesApi.list({ q: term, page: 1, pageSize: 20 }).pipe(
            map((page) => ({ items: page.items, failed: false as const })),
            catchError(() => of({ items: [] as VehicleListItem[], failed: true as const })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (result.failed) {
          this.listError.set('Could not search vehicles.');
          this.items.set([]);
          return;
        }
        this.listError.set(null);
        this.items.set(result.items);
      });
  }

  onPanelQueryInput(value: string): void {
    this.panelQuery.set(value);
    this.query$.next(value);
  }

  openPanel(): void {
    this.open.set(true);
    const current = this.value();
    if (current) {
      this.panelQuery.set(current.plateNumber);
    }
    this.query$.next(this.panelQuery());
    queueMicrotask(() => this.searchInput()?.nativeElement.focus());
  }

  closePanel(): void {
    this.open.set(false);
  }

  pick(item: VehicleListItem): void {
    this.value.set(item);
    this.panelQuery.set(item.plateNumber);
    this.closePanel();
  }

  clearSelection(): void {
    this.value.set(null);
    this.panelQuery.set('');
    this.items.set([]);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.closePanel();
    }
  }
}