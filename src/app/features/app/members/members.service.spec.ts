import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { EffectivePermissionReport, MemberRoleMatrix, MembersService, MemberWrite, memberLifecycleLabel } from './members.service';

describe('MembersService', () => {
  const base = environment.apiUrl + '/tenant/workspace';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const actor = 'a0b0c0d0-1234-4321-aaaa-123456789abc';
  const caps = { canViewMembers: true, canCreateMembers: true, canUpdateMembers: true, canChangeMemberState: true, canInviteMembers: true, canIssueTemporaryPassword: true, canViewRoles: true, canAssignMemberRoles: true, canViewGroups: true, canViewMemberEffectivePermissions: true };
  const body: MemberWrite = { userName: ' staff ', firstName: ' A ', lastName: ' B ', email: ' ' };
  let service: MembersService, http: HttpTestingController, csrf: number, allowed: boolean, afterRefresh: boolean, rolesPage: boolean, groupsPage: boolean, assignmentAction: boolean, issueAction: boolean;
  beforeEach(() => {
    csrf = 0;
    allowed = afterRefresh = rolesPage = groupsPage = assignmentAction = issueAction = true;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { session: () => ({ user: { id: actor }, context: { tenantId: 'tenant' } }),
        allows: (key: string) => allowed && (key !== 'TENANT.ROLES.READ' || rolesPage) && (key !== 'TENANT.GROUPS.READ' || groupsPage) &&
          (key !== 'TENANT.MEMBERS.ISSUE-TEMP-PASSWORD' || issueAction) && (key !== 'TENANT.MEMBERS.ASSIGN-ROLES' || assignmentAction), load: () => { allowed = afterRefresh; return of(undefined); } } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(MembersService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses server paging and whitelists member creation after live capability and CSRF', () => {
    service.list(2).subscribe();
    const list = http.expectOne(base + '/members?page=2');
    expect(list.request.method).toBe('GET');
    list.flush({ items: [], page: 2, hasNext: false, totalCount: 0 });
    service.create({ ...body, tenantId: 'foreign', isActive: true, autoAssignedBranchId: 'spoofed' } as MemberWrite)
      .subscribe(row => expect(row.autoAssignedBranchId).toBe('98765432-1111-2222-3333-123456789abc'));
    http.expectNone(base + '/members');
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const create = http.expectOne(base + '/members');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ userName: 'staff', firstName: 'A', lastName: 'B', email: null });
    expect(create.request.headers.has('Authorization')).toBe(false);
    expect(csrf).toBe(1);
    create.flush({ id, isActive: false, autoAssignedBranchId: '98765432-1111-2222-3333-123456789abc' });
  });
  it('checks invite and initial password capability separately, using exact target routes', () => {
    service.invite(id).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    http.expectOne(base + '/members/' + id + '/invitations').flush({ status: 'submitted' });
    service.issue(id).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    http.expectOne(base + '/members/' + id + '/temporary-password').flush({ expiresAtUtc: '2030-01-01' });
    expect(csrf).toBe(2);
  });
  it('denies revoked permission, self, malformed target or missing live capability before mutation', () => {
    let status = 0;
    service.issue(actor).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.invite('../other').subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.create(body).subscribe({ error: e => status = e.status });
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canCreateMembers: false });
    expect(status).toBe(403);
    afterRefresh = false;
    service.create(body).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    http.expectNone(base + '/members');
    expect(csrf).toBe(0);
  });
  const activeRole = '11111111-2222-3333-4444-555555555555';
  const inactiveRole = '22222222-2222-3333-4444-555555555555';
  const retainedRole = '33333333-2222-3333-4444-555555555555';
  const rolesUrl = base + '/members/' + id + '/roles';
  const matrix: MemberRoleMatrix = { userId: id, userName: 'staff', version: 'AAAAAAAAAAA=', canEdit: true,
    roles: [
      { id: activeRole, name: 'Staff', assigned: false, isActive: true },
      { id: inactiveRole, name: 'No longer active', assigned: false, isActive: false },
      { id: retainedRole, name: 'Old assignment', assigned: true, isActive: false },
    ] };
  it('requires both PAGEs for read and rejects mismatched or duplicate role matrix data', () => {
    service.roleMatrix(id).subscribe(value => expect(value).toEqual(matrix));
    http.expectOne(rolesUrl).flush(matrix);
    let status = 0;
    service.roleMatrix(id).subscribe({ error: err => status = err.status });
    http.expectOne(rolesUrl).flush({ ...matrix, userId: actor });
    expect(status).toBe(400);
    service.roleMatrix(id).subscribe({ error: err => status = err.status });
    http.expectOne(rolesUrl).flush({ ...matrix, roles: [matrix.roles[0], matrix.roles[0]] });
    expect(status).toBe(400);
    rolesPage = false;
    service.roleMatrix(id).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
  });
  it('replaces direct roles with original version, permits retaining/revoking inactive existing links', () => {
    service.replaceRoles(matrix, [activeRole, retainedRole]).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const save = http.expectOne(rolesUrl);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ expectedVersion: matrix.version, roleIds: [activeRole, retainedRole] });
    save.flush({ version: 'AQAAAAAAAAA=' });
    service.replaceRoles({ ...matrix, version: 'AQAAAAAAAAA=' }, []).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const revoke = http.expectOne(rolesUrl);
    expect(revoke.request.body).toEqual({ expectedVersion: 'AQAAAAAAAAA=', roleIds: [] });
    revoke.flush({ version: 'AgAAAAAAAAA=' });
    expect(csrf).toBe(2);
  });
  it('denies protected target, new inactive/foreign/duplicate roles, missing ACTION and revoked capability', () => {
    let status = 0;
    const reject = (m: MemberRoleMatrix, ids: string[]) =>
      service.replaceRoles(m, ids).subscribe({ error: err => status = err.status });
    reject({ ...matrix, canEdit: false }, []);
    expect(status).toBe(403);
    reject({ ...matrix, userId: actor }, []);
    expect(status).toBe(403);
    reject(matrix, [inactiveRole]);
    expect(status).toBe(403);
    reject(matrix, [actor]);
    expect(status).toBe(403);
    reject(matrix, [activeRole, activeRole]);
    expect(status).toBe(403);
    assignmentAction = false;
    reject(matrix, [activeRole]);
    expect(status).toBe(403);
    assignmentAction = true;
    reject(matrix, [activeRole]);
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canAssignMemberRoles: false });
    expect(status).toBe(403);
    rolesPage = false;
    reject(matrix, [activeRole]);
    expect(status).toBe(403);
    http.expectNone(() => true);
    expect(csrf).toBe(0);
  });
  const effective: EffectivePermissionReport = { userId: id, userName: 'member', userActive: true, isOwner: false, items: [
    { code: 'TENANT.MEMBERS.READ', name: 'Members', kind: 'PAGE', route: '/dashboard/members', registered: true,
      allowed: false, decision: 'direct_deny', moreSources: false,
      sources: [{ kind: 'direct_deny' }, { kind: 'role', roleId: activeRole, roleName: 'Staff' }] },
  ] };
  it('reads the exact report without a write or recomputing the effective decision', () => {
    service.effectivePermissions(id, caps).subscribe(report => {
      expect(report.items[0].allowed).toBe(false);
      expect(report.items[0].sources.length).toBe(2);
    });
    const req = http.expectOne(base + '/members/' + id + '/effective-permissions');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(effective);
    expect(csrf).toBe(0);
  });
  it('requires all three PAGEs plus the owner-only server capability', () => {
    let status = 0;
    const reject = (c: typeof caps) => service.effectivePermissions(id, c).subscribe({ error: err => status = err.status });
    reject({ ...caps, canViewMemberEffectivePermissions: false });
    expect(status).toBe(403);
    groupsPage = false;
    reject(caps);
    expect(status).toBe(403);
    groupsPage = true;
    rolesPage = false;
    reject(caps);
    expect(status).toBe(403);
    http.expectNone(() => true);
  });
  it('rejects mismatched target, duplicate permission and malformed source', () => {
    const endpoint = base + '/members/' + id + '/effective-permissions';
    let status = 0;
    for (const bad of [{ ...effective, userId: actor }, { ...effective, items: [effective.items[0], effective.items[0]] },
      { ...effective, items: [{ ...effective.items[0], sources: [{ kind: 'group_role', roleId: activeRole }] }] }]) {
      service.effectivePermissions(id, caps).subscribe({ error: err => status = err.status });
      http.expectOne(endpoint).flush(bad);
      expect(status).toBe(400);
    }
  });
  it('creates member and initial credential using one exact endpoint after both live capabilities and CSRF', () => {
    service.createWithInitialPassword(body).subscribe(result => expect(result.member.autoAssignedBranchId).toBeNull());
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const req = http.expectOne(base + '/members/with-initial-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userName: 'staff', firstName: 'A', lastName: 'B', email: null });
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(csrf).toBe(1);
    req.flush({ member: { id, userName: 'staff', isActive: false, autoAssignedBranchId: null }, temporaryPassword: 'AAAAAA-AAAAAA-AAAAAA-AAAAAA', expiresAtUtc: '2030-01-01' });
    http.expectNone(base + '/members');
  });
  it('blocks atomic creation when the issue grant or live feature capability is absent; no fallback write', () => {
    let status = 0;
    issueAction = false;
    service.createWithInitialPassword(body).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
    issueAction = true;
    expect(service.canCreateWithInitialPassword({ ...caps, canIssueTemporaryPassword: false })).toBe(false);
    service.createWithInitialPassword(body).subscribe({ error: err => status = err.status });
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canIssueTemporaryPassword: false });
    expect(status).toBe(403);
    expect(csrf).toBe(0);
    http.expectNone(() => true);
  });
  it('updates only names and reviewed row version via exact profile endpoint', () => {
    const profile = { id, userName: 'staff', firstName: 'A', lastName: 'B', version: 'AQAAAAAAAAA=' };
    service.profile(id, caps).subscribe();
    http.expectOne(base + '/members/' + id + '/profile').flush(profile);
    service.updateProfile(profile, { firstName: ' New ', lastName: ' Name ' }).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const req = http.expectOne(base + '/members/' + id + '/profile');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ firstName: 'New', lastName: 'Name', expectedVersion: profile.version });
    req.flush({ ...profile, firstName: 'New', lastName: 'Name', version: 'AgAAAAAAAAA=' });
    expect(csrf).toBe(1);
  });
  it('does not send profile update when live capability is revoked', () => {
    let status = 0;
    service.updateProfile({ id, userName: 'staff', firstName: 'A', lastName: 'B', version: 'AQAAAAAAAAA=' },
      { firstName: 'C', lastName: 'D' }).subscribe({ error: err => status = err.status });
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canUpdateMembers: false });
    expect(status).toBe(403);
    http.expectNone(() => true);
    expect(csrf).toBe(0);
  });
  it('changes only a reviewed state and version, after a fresh capability and CSRF', () => {
    const row = { id, userName: 'staff', email: null, firstName: 'A', lastName: 'B', isActive: true,
      lifecycleStatus: 'active' as const, canChangeState: true, stateVersion: 'AQAAAAAAAAA=' };
    expect(service.canChangeState(row, caps)).toBe(true);
    service.changeState(row).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const req = http.expectOne(base + '/members/' + id + '/state');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ isActive: false, expectedVersion: row.stateVersion });
    req.flush({ id, isActive: false, version: 'AgAAAAAAAAA=' });
    expect(csrf).toBe(1);
    expect(service.canChangeState({ ...row, isActive: false, lifecycleStatus: 'pending_activation' }, caps)).toBe(false);
    expect(service.canChangeState({ ...row, isActive: false, lifecycleStatus: 'inactive_unknown' }, caps)).toBe(false);
    expect(service.canChangeState({ ...row, id: actor }, caps)).toBe(false);
    expect(service.canChangeState(row, { ...caps, canChangeMemberState: false })).toBe(false);
    service.changeState({ ...row, isActive: false, lifecycleStatus: 'inactive_previously_activated' })
      .subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canChangeMemberState: false });
    http.expectNone(() => true);
  });
  it('only offers initial onboarding for confirmed pending local targets', () => {
    const row = { id, userName: 'staff', email: null, firstName: 'A', lastName: 'B', isActive: false };
    expect(service.canTarget(row)).toBe(false);
    expect(service.canTarget({ ...row, lifecycleStatus: 'inactive_unknown' })).toBe(false);
    expect(service.canTarget({ ...row, lifecycleStatus: 'inactive_previously_activated' })).toBe(false);
    expect(service.canTarget({ ...row, lifecycleStatus: 'pending_activation' })).toBe(true);
    expect(service.canTarget({ ...row, id: actor, lifecycleStatus: 'pending_activation' })).toBe(false);
    expect(service.canTarget({ ...row, isActive: true, lifecycleStatus: 'pending_activation' })).toBe(false);
    expect(memberLifecycleLabel({ ...row, lifecycleStatus: 'pending_activation' })).toBe('در انتظار فعال‌سازی');
    expect(memberLifecycleLabel({ ...row, lifecycleStatus: 'inactive_previously_activated' })).toBe('غیرفعال (سابقه فعال‌سازی)');
  });
});
