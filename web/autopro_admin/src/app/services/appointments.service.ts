import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

import { API_BASE_URL } from '../core/api-config';
import { PagedResult } from '../models/pagination.models';
import {
  AppointmentDetail,
  AppointmentListItem,
  AppointmentStatus,
  AppointmentWritePayload,
} from '../models/appointment.models';

export interface AppointmentListOptions {
  q?: string;
  status?: AppointmentStatus;
  from?: string;
  to?: string;
  upcoming?: boolean;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class AppointmentsService {
  private readonly http = inject(HttpClient);

  list(options?: AppointmentListOptions) {
    let params = new HttpParams();
    const q = options?.q?.trim();
    if (q) params = params.set('q', q);
    if (options?.status) params = params.set('status', options.status);
    if (options?.from) params = params.set('from', options.from);
    if (options?.to) params = params.set('to', options.to);
    if (options?.upcoming === true) params = params.set('upcoming', 'true');
    if (options?.page != null) params = params.set('page', String(options.page));
    if (options?.pageSize != null) params = params.set('pageSize', String(options.pageSize));

    return this.http.get<PagedResult<AppointmentListItem>>(
      `${API_BASE_URL}/api/v1/admin/appointments`,
      { params },
    );
  }

  getById(id: string) {
    return this.http.get<AppointmentDetail>(`${API_BASE_URL}/api/v1/admin/appointments/${id}`);
  }

  create(payload: AppointmentWritePayload) {
    return this.http.post<AppointmentDetail>(`${API_BASE_URL}/api/v1/admin/appointments`, payload);
  }

  update(id: string, payload: AppointmentWritePayload) {
    return this.http.put<AppointmentDetail>(
      `${API_BASE_URL}/api/v1/admin/appointments/${id}`,
      payload,
    );
  }

  cancel(id: string) {
    return this.http.post<AppointmentDetail>(
      `${API_BASE_URL}/api/v1/admin/appointments/${id}/cancel`,
      {},
    );
  }

  delete(id: string) {
    return this.http.delete(`${API_BASE_URL}/api/v1/admin/appointments/${id}`);
  }
}