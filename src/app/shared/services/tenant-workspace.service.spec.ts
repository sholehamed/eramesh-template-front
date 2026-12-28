import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { TenantWorkspaceService } from './tenant-workspace.service';
import { BffBrowserSessionService } from './bff-browser-session.service';

describe('TenantWorkspaceService', () => {
  let service: TenantWorkspaceService;
  let http: HttpTestingController;
  const base = environment.apiUrl + '/tenant/workspace';
  const tenantId = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const session = {
    authenticated: true,
    user: { id: 'a0b0c0d0-1234-4321-aaaa-123456789abc', username: 'owner', displayName: 'Owner' },
    context: { type: 'tenant', tenantId, tenantSlug: 'salon-one' },
  };
  const summary = { tenant: { id: tenantId, slug: 'salon-one', name: 'Salon' },
    profile: null, mainBranch: null, branchesCount: 0, subscriptionStatus: 'pending_activation' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TenantWorkspaceService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const first = { id: '11111111-2222-3333-4444-555555555555', name: 'Main', isMain: true };
  const second = { id: '22222222-2222-3333-4444-555555555555', name: 'Second', isMain: false };
  const emptyContext = { actorId: session.user.id, tenantId, items: [] as (typeof first)[], selectedBranchId: null as string | null };
  function reply(id = tenantId, branches = emptyContext): void {
    const s = http.expectOne(environment.bffUrl + '/session');
    expect(s.request.headers.has('Authorization')).toBe(false);
    s.flush(session);
    const r = http.expectOne(base);
    expect(r.request.method).toBe('GET');
    expect(r.request.headers.has('Authorization')).toBe(false);
    expect(r.request.params.keys()).toEqual([]);
    r.flush({ ...summary, tenant: { ...summary.tenant, id } });
    http.expectOne(base + '/navigation/me').flush([{ title: 'Workspace', items: [
      { title: 'Home', route: '/dashboard', childs: [] },
      { title: 'Members', route: '/dashboard/members', childs: [] },
      { title: 'Branches', route: '/dashboard/branches', childs: [] },
      { title: 'Roles', route: '/dashboard/roles', childs: [] },
      { title: 'Groups', route: '/dashboard/groups', childs: [] },
      { title: 'Unknown', route: 'https://example.com', childs: [] },
      { title: 'External', externalUrl: 'https://example.com', childs: [] },
    ] }]);
    http.expectOne(base + '/branch-context').flush(branches);
    http.expectOne(base + '/ui-access/me').flush({ entries: [
      { key: 'TENANT.MEMBERS.READ', kind: 'PAGE', route: '/dashboard/members', allowed: true },
      { key: 'TENANT.MEMBERS.CREATE', kind: 'ACTION', route: '/dashboard/members', allowed: false },
    ] });
  }

  it('hydrates only after the cookie session and matching workspace; renders only mounted routes', () => {
    service.load().subscribe();
    expect(service.summary()).toBeNull();
    reply();
    expect(service.summary()?.tenant.id).toBe(tenantId);
    expect(service.navigation()[0].items.map(item => item.route)).toEqual(['/dashboard', '/dashboard/members', '/dashboard/branches', '/dashboard/roles', '/dashboard/groups']);
    expect(service.allows('TENANT.MEMBERS.READ')).toBe(true);
    expect(service.allows('TENANT.MEMBERS.CREATE')).toBe(false);
    expect(service.allows('unknown')).toBe(false);
  });

  it('fails closed on a different tenant and clears all prior state', () => {
    service.load().subscribe();
    reply();
    let status = 0;
    service.load().subscribe({ error: error => { status = error.status; } });
    reply('11111111-2222-3333-4444-555555555555');
    expect(status).toBe(403);
    expect(service.session()).toBeNull();
    expect(service.navigation()).toEqual([]);
    expect(service.allows('TENANT.MEMBERS.READ')).toBe(false);
  });

  it('does not request workspace data for an absent or system session', () => {
    let status = 0;
    service.load().subscribe({ error: error => { status = error.status; } });
    http.expectOne(environment.bffUrl + '/session').flush(null, {status: 401, statusText: 'Unauthorized'});
    expect(status).toBe(401);
    http.expectNone(base);
    service.load().subscribe({ error: error => { status = error.status; } });
    http.expectOne(environment.bffUrl + '/session').flush({ ...session, context: { type: 'system' } });
    expect(status).toBe(403);
    http.expectNone(base);
  });

  it('automatically displays only the verified sole eligible branch and does not issue a selection write', () => {
    service.load().subscribe();
    reply(tenantId, { ...emptyContext, items: [second], selectedBranchId: second.id });
    expect(service.branchContext()?.selectedBranchId).toBe(second.id);
    let status = 0;
    service.chooseBranch(second.id).subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    http.expectNone(base + '/branch-context');
  });

  it('selects only a current eligible branch with CSRF and reads back the server preference', () => {
    const many = { ...emptyContext, items: [first, second] };
    service.load().subscribe();
    reply(tenantId, many);
    let status = 0;
    service.chooseBranch('33333333-2222-3333-4444-555555555555').subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    service.chooseBranch(second.id).subscribe();
    http.expectOne(environment.bffUrl + '/auth/csrf').flush(null);
    const select = http.expectOne({ method: 'PUT', url: base + '/branch-context' });
    expect(select.request.body).toEqual({ branchId: second.id });
    select.flush({ ...many, selectedBranchId: second.id });
    http.expectOne({ method: 'GET', url: base + '/branch-context' }).flush({ ...many, selectedBranchId: second.id });
    expect(service.branchContext()?.selectedBranchId).toBe(second.id);
  });

  it('discards invalid branch data without removing tenant-global administration', () => {
    service.load().subscribe();
    reply(tenantId, { ...emptyContext, items: [first], selectedBranchId: second.id });
    expect(service.branchContext()).toBeNull();
    expect(service.summary()?.tenant.id).toBe(tenantId);
    expect(service.allows('TENANT.MEMBERS.READ')).toBe(true);
  });

  it('revokes all browser tickets only after CSRF and rejects a changed session', () => {
    const bff = TestBed.inject(BffBrowserSessionService);
    const endpoint = environment.bffUrl + '/auth/logout-all';
    let current = true;
    bff.logoutAll(() => current).subscribe();
    http.expectNone(endpoint);
    http.expectOne(environment.bffUrl + '/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    const req = http.expectOne({ method: 'POST', url: endpoint });
    expect(req.request.body).toEqual({});
    req.flush(null, { status: 204, statusText: 'No Content' });
    bff.logoutAll(() => current).subscribe({ error: err => expect(err.status).toBe(403) });
    current = false;
    http.expectOne(environment.bffUrl + '/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    http.expectNone(endpoint);
    current = true;
    bff.logoutAll(() => current).subscribe({ error: err => expect(err.status).toBe(503) });
    http.expectOne(environment.bffUrl + '/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(endpoint).flush(null, { status: 503, statusText: 'Unavailable' });
  });

  it('bootstraps CSRF before logout, and clears state only on success', () => {
    service.load().subscribe();
    reply();
    service.logout().subscribe();
    const csrf = http.expectOne(environment.bffUrl + '/auth/csrf');
    expect(csrf.request.method).toBe('GET');
    http.expectNone(environment.bffUrl + '/auth/logout');
    csrf.flush(null, { status: 204, statusText: 'No Content' });
    const logout = http.expectOne(environment.bffUrl + '/auth/logout');
    expect(logout.request.method).toBe('POST');
    expect(logout.request.headers.has('Authorization')).toBe(false);
    expect(service.session()).not.toBeNull();
    logout.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.session()).toBeNull();
  });
});
