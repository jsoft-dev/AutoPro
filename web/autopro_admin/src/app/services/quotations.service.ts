import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

import { API_BASE_URL } from '../core/api-config';
import { PagedResult } from '../models/pagination.models';
import {
  QuotationDetail,
  QuotationListItem,
  QuotationWritePayload,
} from '../models/quotation.models';

@Injectable({ providedIn: 'root' })
export class QuotationsService {
  private readonly http = inject(HttpClient);

  list(options?: { q?: string; page?: number; pageSize?: number }) {
    let params = new HttpParams();
    const q = options?.q?.trim();
    if (q) params = params.set('q', q);
    if (options?.page != null) params = params.set('page', String(options.page));
    if (options?.pageSize != null) params = params.set('pageSize', String(options.pageSize));
    return this.http.get<PagedResult<QuotationListItem>>(
      `${API_BASE_URL}/api/v1/admin/quotations`,
      { params },
    );
  }

  getById(id: string) {
    return this.http.get<QuotationDetail>(`${API_BASE_URL}/api/v1/admin/quotations/${id}`);
  }

  create(payload: QuotationWritePayload) {
    return this.http.post<QuotationDetail>(`${API_BASE_URL}/api/v1/admin/quotations`, payload);
  }

  update(id: string, payload: QuotationWritePayload) {
    return this.http.put<QuotationDetail>(`${API_BASE_URL}/api/v1/admin/quotations/${id}`, payload);
  }

  delete(id: string) {
    return this.http.delete(`${API_BASE_URL}/api/v1/admin/quotations/${id}`);
  }
}