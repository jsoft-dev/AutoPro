import { Component, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe, CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { QuotationsService } from '../../services/quotations.service';
import { QuotationListItem } from '../../models/quotation.models';
import { DEFAULT_PAGE_SIZE } from '../../models/pagination.models';
import { PaginationComponent } from '../../shared/pagination.component';

@Component({
  selector: 'app-quotation-list',
  standalone: true,
  imports: [RouterLink, DatePipe, CurrencyPipe, FormsModule, PaginationComponent],
  templateUrl: './quotation-list.component.html',
  styleUrl: './quotation-list.component.scss',
})
export class QuotationListComponent implements OnInit {
  private readonly api = inject(QuotationsService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<QuotationListItem[]>([]);
  readonly searchQuery = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  readonly totalCount = signal(0);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const q = this.searchQuery().trim() || undefined;
    this.api.list({ q, page: this.page(), pageSize: this.pageSize() }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.page.set(result.page);
        this.totalCount.set(result.totalCount);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message ?? 'Could not load quotations.');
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
}