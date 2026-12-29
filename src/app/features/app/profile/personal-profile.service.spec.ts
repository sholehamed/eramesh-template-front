import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService, TenantBrowserSession } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { PersonalProfile, PersonalProfileService } from './personal-profile.service';

describe('PersonalProfileService', () => {
  const tenant = '11111111-2222-3333-4444-555555555555';
  const actor = '22222222-2222-3333-4444-555555555555';
  const initial: TenantBrowserSession = { authenticated: true, user: { id: actor, username: 'member', displayName: 'Member' },
    context: { type: 'tenant', tenantId: tenant, tenantSlug: 'demo' } };
  const profile: PersonalProfile = { id: actor, tenantId: tenant, userName: 'member', email: null,
    firstName: 'First', lastName: 'Last', version: 'AAAAAAAAAAA=', canEdit: true };
  const url = environment.apiUrl + '/tenant/workspace/profile/me';
  let session: TenantBrowserSession | null, service: PersonalProfileService, http: HttpTestingController, csrf: number;
  beforeEach(() => {
    session = initial; csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { session: () => session } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(PersonalProfileService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads only the current authenticated account and rejects foreign and stale responses', () => {
    service.read(initial).subscribe(row => expect(row).toEqual(profile));
    http.expectOne({ method: 'GET', url }).flush(profile);
    service.read(initial).subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectOne(url).flush({ ...profile, id: tenant });
    service.read(initial).subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectOne(url).flush({ ...profile, canEdit: true, version: '' });
    service.read(initial).subscribe({ error: e => expect(e.status).toBe(403) });
    session = { ...initial };
    http.expectOne(url).flush(profile);
  });
  it('changes own password with CSRF, code-free 204 and no client targeting', () => {
    const endpoint = url + '/password';
    service.changePassword(initial, 'old-synthetic-value', 'new-synthetic-value').subscribe();
    const req = http.expectOne({ method: 'POST', url: endpoint });
    expect(req.request.body).toEqual({ currentPassword: 'old-synthetic-value', newPassword: 'new-synthetic-value' });
    expect(csrf).toBe(1);
    req.flush(null, { status: 204, statusText: 'No Content' });
    service.changePassword(initial, 'same-synthetic-value', 'same-synthetic-value')
      .subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectNone(endpoint);
    service.changePassword(initial, 'old-synthetic-value', 'new-synthetic-value')
      .subscribe({ error: e => expect(e.status).toBe(403) });
    session = { ...initial };
    http.expectOne(endpoint).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('updates names only with CSRF and the exact profile version, never a target ID', () => {
    const updated = { ...profile, firstName: 'New', version: 'AQAAAAAAAAA=' };
    service.update(initial, profile, { firstName: ' New ', lastName: 'Last' }).subscribe(row => expect(row).toEqual(updated));
    const req = http.expectOne({ method: 'PUT', url });
    expect(req.request.body).toEqual({ firstName: 'New', lastName: 'Last', expectedVersion: profile.version });
    expect(csrf).toBe(1);
    req.flush(updated);
    service.update(initial, { ...profile, canEdit: false }, { firstName: 'New', lastName: 'Last' })
      .subscribe({ error: e => expect(e.status).toBe(403) });
    service.update(initial, profile, { firstName: '', lastName: 'Last' })
      .subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectNone(url);
    expect(csrf).toBe(1);
  });

  it('uploads raw own avatar with CSRF and strong version, and rejects stale or invalid results', () => {
    const endpoint = url + '/avatar';
    const file = new File(['image'], 'avatar.png', { type: 'image/png' });
    const updated = { ...profile, version: 'AQAAAAAAAAA=' };
    service.replaceAvatar(initial, profile, file).subscribe(row => expect(row).toEqual(updated));
    const req = http.expectOne({ method: 'PUT', url: endpoint });
    expect(req.request.body).toBe(file);
    expect(req.request.headers.get('Content-Type')).toBe('image/png');
    expect(req.request.headers.get('If-Match')).toBe('"AAAAAAAAAAA="');
    expect(csrf).toBe(1);
    req.flush(updated);
    service.replaceAvatar(initial, profile, new File(['x'], 'bad.svg', { type: 'image/svg+xml' }))
      .subscribe({ error: e => expect(e.status).toBe(415) });
    service.replaceAvatar(initial, profile, new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))
      .subscribe({ error: e => expect(e.status).toBe(413) });
    service.replaceAvatar(initial, { ...profile, canEdit: false }, file)
      .subscribe({ error: e => expect(e.status).toBe(403) });
    http.expectNone(endpoint);
    expect(csrf).toBe(1);
    service.replaceAvatar(initial, profile, file).subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectOne(endpoint).flush(profile);
    service.replaceAvatar(initial, profile, file).subscribe({ error: e => expect(e.status).toBe(403) });
    session = { ...initial };
    http.expectOne(endpoint).flush(updated);
  });

  it('reads only a bounded thumbnail for the current session', () => {
    const endpoint = url + '/avatar';
    const blob = new Blob(['fixture'], { type: 'image/webp' });
    service.previewAvatar(initial).subscribe(row => expect(row).toBe(blob));
    const req = http.expectOne({ method: 'GET', url: endpoint });
    expect(req.request.responseType).toBe('blob');
    req.flush(blob);
    service.previewAvatar(initial).subscribe({ error: e => expect(e.status).toBe(502) });
    http.expectOne(endpoint).flush(new Blob(['bad'], { type: 'text/html' }));
    service.previewAvatar(initial).subscribe({ error: e => expect(e.status).toBe(403) });
    session = { ...initial };
    http.expectOne(endpoint).flush(blob);
    expect(csrf).toBe(0);
  });
});
