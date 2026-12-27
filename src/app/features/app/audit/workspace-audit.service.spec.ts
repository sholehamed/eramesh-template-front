import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { AuditCapabilities, AuditEntry, WorkspaceAuditService } from './workspace-audit.service';

describe('WorkspaceAuditService', () => {
  const base = environment.apiUrl + '/tenant/workspace';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const other = 'a0b0c0d0-1234-4321-aaaa-123456789abc';
  const entry: AuditEntry = { id, category: 'member_role', action: 'grant', occurredAtUtc: '2026-01-01T12:00:00Z',
    actorUserId: other, actorUserName: null, targetUserId: id, targetUserName: null, roleName: 'Staff' };
  const integrity = { memberLinks: 1, roleLinks: 2, ownerMemberLinks: 0, invalidMemberLinks: 0, invalidRoleLinks: 0,
    unattributedMemberLinks: 1, unattributedRoleLinks: 0 };
  const caps: AuditCapabilities = { canViewMembers: true, canViewMemberAudit: true, canViewGroups: true,
    canViewRoles: true, canViewGroupAudit: true, canViewRoleAudit: true };
  let service: WorkspaceAuditService, http: HttpTestingController;
  let members: boolean, groups: boolean, roles: boolean;
  beforeEach(() => {
    members = groups = roles = true;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { allows: (key: string, kind: string, route: string) => kind === 'PAGE' &&
        ((members && key === 'TENANT.MEMBERS.READ' && route === '/dashboard/members') ||
        (groups && key === 'TENANT.GROUPS.READ' && route === '/dashboard/groups') ||
        (roles && key === 'TENANT.ROLES.READ' && route === '/dashboard/roles')) } }] });
    service = TestBed.inject(WorkspaceAuditService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the exact member filter or tenant-wide timeline; keeps missing names', () => {
    service.memberPage(id, 1, caps).subscribe(data => expect(data.items[0].actorUserName).toBeNull());
    const req = http.expectOne(base + '/members/audit?page=1&memberId=' + id);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ items: [entry], pageNumber: 1, hasNext: false });
    service.memberPage(null, 2, caps).subscribe();
    http.expectOne(base + '/members/audit?page=2').flush({ items: [], pageNumber: 2, hasNext: false });
  });

  it('gates member and group history independently without unnecessary PAGE requirements', () => {
    let status = 0;
    roles = false;
    service.memberPage(null, 1, caps).subscribe();
    http.expectOne(base + '/members/audit?page=1').flush({ items: [], pageNumber: 1, hasNext: false });
    service.groupPage(id, 1, caps).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    roles = true;
    service.groupPage(id, 1, { ...caps, canViewGroupAudit: false }).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    service.memberPage(null, 1, { ...caps, canViewMemberAudit: false }).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
  });

  it('rejects a wrong member filter, mismatched page or inconsistent continuation', () => {
    const url = base + '/members/audit?page=1&memberId=' + id;
    let status = 0;
    for (const data of [{ items: [{ ...entry, targetUserId: other }], pageNumber: 1, hasNext: false },
      { items: [entry], pageNumber: 2, hasNext: false }, { items: [entry], pageNumber: 1, hasNext: true }]) {
      service.memberPage(id, 1, caps).subscribe({ error: err => status = err.status });
      http.expectOne(url).flush(data);
      expect(status).toBe(400);
    }
  });

  it('reads the scoped group snapshot and rejects wrong group or invalid diagnostic count', () => {
    const url = base + '/groups/' + id + '/audit?page=1';
    const page = { groupId: id, groupName: 'Staff', integrity, items: [{ ...entry, category: 'group_role' }], pageNumber: 1, hasNext: false };
    service.groupPage(id, 1, caps).subscribe(result => expect(result.integrity.unattributedMemberLinks).toBe(1));
    http.expectOne(url).flush(page);
    let status = 0;
    for (const data of [{ ...page, groupId: other }, { ...page, integrity: { ...integrity, roleLinks: -1 } }]) {
      service.groupPage(id, 1, caps).subscribe({ error: err => status = err.status });
      http.expectOne(url).flush(data);
      expect(status).toBe(400);
    }
  });
  it('reads the scoped role timeline only with all PAGEs and owner capability', () => {
    const url = base + '/roles/' + id + '/audit?page=1';
    const page = { roleId: id, roleName: 'Staff', items: [{ ...entry, category: 'role_permission',
      permissionId: other, permissionCode: 'TENANT.MEMBERS.READ' }], pageNumber: 1, hasNext: false };
    service.rolePage(id, 1, caps).subscribe(result => expect(result.items[0].permissionCode).toBe('TENANT.MEMBERS.READ'));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(page);
    let status = 0;
    groups = false;
    service.rolePage(id, 1, caps).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    groups = true;
    service.rolePage(id, 1, { ...caps, canViewRoleAudit: false }).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
  });
  it('rejects mismatched role and incomplete grant event', () => {
    const url = base + '/roles/' + id + '/audit?page=1';
    const page = { roleId: id, roleName: 'Staff', items: [{ ...entry, category: 'role_permission',
      permissionId: other, permissionCode: 'TENANT.MEMBERS.READ' }], pageNumber: 1, hasNext: false };
    let status = 0;
    for (const bad of [{ ...page, roleId: other }, { ...page, items: [{ ...entry, category: 'group_role' }] }]) {
      service.rolePage(id, 1, caps).subscribe({ error: err => status = err.status });
      http.expectOne(url).flush(bad);
      expect(status).toBe(400);
    }
  });
});
