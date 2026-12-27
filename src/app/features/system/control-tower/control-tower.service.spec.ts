import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ControlTowerService, SanitizedTrace, validTrace, validTraceId } from './control-tower.service';

const id = 'a'.repeat(32);
const trace: SanitizedTrace = {
  traceId: id, service: 'fixture', state: 'Captured', truncated: false, startedAtUtc: '2026-01-01T00:00:00Z', durationMs: 2,
  spans: [{ spanId: '1'.repeat(16), parentSpanId: null, name: 'db.ef.command', category: 'sql',
    startedAtUtc: '2026-01-01T00:00:00Z', durationMs: 2, error: false, attributes: {} }],
};
describe('Control Tower contract', () => {
  it('uses the existing sanitized System endpoint and normalized ID', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(ControlTowerService).readTrace(id.toUpperCase()).subscribe(value => expect(value).toEqual(trace));
    const req = http.expectOne(environment.apiUrl + '/system/ControlTower/traces/' + id);
    expect(req.request.method).toBe('GET');
    req.flush(trace);
    http.verify();
  });
  it('rejects invalid IDs, mismatched response and incomplete contract', () => {
    expect(validTraceId(id)).toBe(true);
    expect(validTraceId('0'.repeat(32))).toBe(false);
    expect(validTraceId(id + '\n')).toBe(false);
    expect(validTraceId('../example')).toBe(false);
    expect(validTrace(trace, id)).toBe(true);
    expect(validTrace(trace, 'b'.repeat(32))).toBe(false);
    expect(validTrace({ ...trace, truncated: true }, id)).toBe(false);
    expect(validTrace({ ...trace, spans: [] }, id)).toBe(false);
  });
});
