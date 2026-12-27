import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';

export interface TraceSpan {
  spanId: string;
  parentSpanId: string | null;
  name: string;
  category: 'http' | 'pipeline' | 'handler' | 'sql';
  startedAtUtc: string;
  durationMs: number;
  error: boolean;
  attributes: Record<string, string>;
}
export interface SanitizedTrace {
  traceId: string;
  state: 'Captured' | 'PartiallyCaptured';
  service: string;
  startedAtUtc: string;
  durationMs: number;
  spans: TraceSpan[];
  truncated: boolean;
}

export function validTraceId(id: string): boolean {
  return /^[\da-fA-F]{32}$/.test(id) && id.length === 32 && !/^0+$/.test(id);
}

export function validTrace(value: SanitizedTrace | null, requested: string): value is SanitizedTrace {
  const validTime = (time: unknown) => typeof time === 'string' && Number.isFinite(Date.parse(time));
  const duration = (num: unknown) => typeof num === 'number' && Number.isFinite(num) && num >= 0;
  if (!value || value.traceId !== requested.toLowerCase() ||
      !['Captured', 'PartiallyCaptured'].includes(value.state) ||
      typeof value.truncated !== 'boolean' || value.truncated !== (value.state === 'PartiallyCaptured') ||
      typeof value.service !== 'string' || value.service.length > 120 || !validTime(value.startedAtUtc) ||
      !duration(value.durationMs) || !Array.isArray(value.spans) || !value.spans.length ||
      value.spans.length > 256) return false;
  return value.spans.every(s => s && /^[a-f0-9]{16}$/.test(s.spanId) && s.spanId.length === 16 &&
      (s.parentSpanId == null || (typeof s.parentSpanId === 'string' && /^[a-f0-9]{16}$/.test(s.parentSpanId) && s.parentSpanId.length === 16)) &&
      typeof s.name === 'string' && s.name.length <= 120 &&
      ['http', 'pipeline', 'handler', 'sql'].includes(s.category) &&
      validTime(s.startedAtUtc) && duration(s.durationMs) && typeof s.error === 'boolean' &&
      s.attributes !== null && typeof s.attributes === 'object' && !Array.isArray(s.attributes));
}

@Injectable({ providedIn: 'root' })
export class ControlTowerService {
  private readonly http = inject(HttpClient);
  readTrace(traceId: string) {
    return this.http.get<SanitizedTrace>(environment.apiUrl + '/system/ControlTower/traces/' + encodeURIComponent(traceId.toLowerCase()));
  }
}
