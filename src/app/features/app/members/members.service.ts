import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface MemberWrite { userName: string; email: string | null; firstName: string; lastName: string; }
export type MemberLifecycleStatus = 'active' | 'pending_activation' | 'inactive_previously_activated' | 'inactive_unknown';
export interface MemberRow { id: string; userName: string; email: string | null; firstName: string | null; lastName: string | null; isActive: boolean; autoAssignedBranchId?: string | null; lifecycleStatus?: MemberLifecycleStatus; canUpdate?: boolean; canChangeState?: boolean; stateVersion?: string | null; }
export interface MemberProfile { id: string; userName: string; firstName: string | null; lastName: string | null; version: string; }
export function memberLifecycleLabel(row: MemberRow): string {
  if (row.isActive === true && row.lifecycleStatus === 'active') return 'فعال';
  if (row.isActive === false && row.lifecycleStatus === 'pending_activation') return 'در انتظار فعال‌سازی';
  if (row.isActive === false && row.lifecycleStatus === 'inactive_previously_activated') return 'غیرفعال (سابقه فعال‌سازی)';
  return row.isActive === true ? 'فعال' : 'غیرفعال (وضعیت نامشخص)';
}
export interface MemberPage { items: MemberRow[]; page: number; hasNext: boolean; totalCount: number; }
export interface MemberCapabilities { canViewMembers: boolean; canCreateMembers: boolean; canUpdateMembers?: boolean; canChangeMemberState?: boolean; canInviteMembers: boolean; canIssueTemporaryPassword: boolean; canViewRoles: boolean; canAssignMemberRoles: boolean; canViewGroups: boolean; canViewMemberEffectivePermissions: boolean; canViewMemberAudit?: boolean; }
export interface InviteReceipt { expiresAtUtc: string; status: string; }
export interface InitialPassword { temporaryPassword: string; expiresAtUtc: string; }
export interface CreatedWithInitialPassword extends InitialPassword { member: MemberRow; }
export interface MemberRoleItem { id: string; name: string; isActive: boolean; assigned: boolean; }
export interface MemberRoleMatrix { userId: string; userName: string; version: string; canEdit: boolean; roles: MemberRoleItem[]; }
export const effectiveDecisions = ['account_inactive', 'duplicate_definition', 'definition_inactive', 'direct_conflict',
  'direct_allow', 'direct_deny', 'role', 'group_role', 'owner_fallback', 'no_definition', 'not_granted'] as const;
export type EffectiveDecision = typeof effectiveDecisions[number];
export const effectiveSourceKinds = ['direct_allow', 'direct_deny', 'direct_conflict', 'role', 'group_role', 'owner_fallback'] as const;
export type EffectiveSourceKind = typeof effectiveSourceKinds[number];
export interface EffectiveSource { kind: EffectiveSourceKind; roleId?: string | null; roleName?: string | null; groupId?: string | null; groupName?: string | null; }
export interface EffectivePermissionItem { code: string; name: string; kind: 'PAGE' | 'ACTION'; route: string; registered: boolean;
  allowed: boolean; decision: EffectiveDecision; sources: EffectiveSource[]; moreSources: boolean; }
export interface EffectivePermissionReport { userId: string; userName: string; userActive: boolean; isOwner: boolean; items: EffectivePermissionItem[]; }
type Action = 'CHANGE-STATE' | 'UPDATE' | 'CREATE' | 'INVITE' | 'ISSUE-TEMP-PASSWORD' | 'ASSIGN-ROLES';
const capabilityKey: Record<Action, keyof MemberCapabilities> = { 'CHANGE-STATE': 'canChangeMemberState', UPDATE: 'canUpdateMembers', CREATE: 'canCreateMembers', INVITE: 'canInviteMembers', 'ISSUE-TEMP-PASSWORD': 'canIssueTemporaryPassword', 'ASSIGN-ROLES': 'canAssignMemberRoles' };
const route = '/dashboard/members';
const validId = (id: string) => typeof id === 'string' && id.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && id !== '00000000-0000-0000-0000-000000000000';
const denied = () => new HttpErrorResponse({ status: 403 });

@Injectable({ providedIn: 'root' })
export class MembersService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly base = environment.apiUrl + '/tenant/workspace';
  canRead(): boolean { return this.workspace.allows('TENANT.MEMBERS.READ', 'PAGE', route); }
  canReadRoles(): boolean {
    return this.canRead() && this.workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles');
  }
  canViewAudit(caps: MemberCapabilities | null): boolean {
    return this.canRead() && caps?.canViewMembers === true && caps.canViewMemberAudit === true;
  }
  canReadEffectivePermissions(): boolean {
    return this.canReadRoles() && this.workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups');
  }
  canViewEffectivePermissions(caps: MemberCapabilities | null): boolean {
    return this.canReadEffectivePermissions() && caps?.canViewMembers === true && caps.canViewRoles === true &&
      caps.canViewGroups === true && caps.canViewMemberEffectivePermissions === true;
  }
  effectivePermissions(id: string, caps: MemberCapabilities | null) {
    if (!this.canViewEffectivePermissions(caps) || !validId(id)) return throwError(denied);
    return this.http.get<EffectivePermissionReport>(this.base + '/members/' + encodeURIComponent(id) + '/effective-permissions').pipe(map(report => {
      if (!report || !validId(report.userId) || report.userId.toLowerCase() !== id.toLowerCase() ||
          typeof report.userName !== 'string' || typeof report.userActive !== 'boolean' || typeof report.isOwner !== 'boolean' ||
          !Array.isArray(report.items) || report.items.length === 0 || report.items.some(item =>
            !item || typeof item.code !== 'string' || !item.code.startsWith('TENANT.') || typeof item.name !== 'string' ||
            (item.kind !== 'PAGE' && item.kind !== 'ACTION') || typeof item.route !== 'string' ||
            typeof item.registered !== 'boolean' || typeof item.allowed !== 'boolean' ||
            !effectiveDecisions.includes(item.decision) || typeof item.moreSources !== 'boolean' ||
            !Array.isArray(item.sources) || item.sources.length > 20 || item.sources.some(source => !this.validSource(source))) ||
          new Set(report.items.map(item => item.code)).size !== report.items.length)
        throw new HttpErrorResponse({ status: 400 });
      return report;
    }));
  }
  private validSource(source: EffectiveSource): boolean {
    if (!source || !effectiveSourceKinds.includes(source.kind)) return false;
    const role = typeof source.roleId === 'string' && validId(source.roleId) && typeof source.roleName === 'string';
    const group = typeof source.groupId === 'string' && validId(source.groupId) && typeof source.groupName === 'string';
    if (source.kind === 'group_role') return role && group;
    if (source.kind === 'role') return role && source.groupId == null && source.groupName == null;
    return source.roleId == null && source.roleName == null && source.groupId == null && source.groupName == null;
  }
  allows(action: Action, capabilities: MemberCapabilities | null): boolean {
    return this.canRead() && this.workspace.allows('TENANT.MEMBERS.' + action, 'ACTION', route) &&
      capabilities?.canViewMembers === true && capabilities[capabilityKey[action]] === true &&
      (action !== 'ASSIGN-ROLES' || (this.canReadRoles() && capabilities.canViewRoles === true));
  }
  canCreateWithInitialPassword(caps: MemberCapabilities | null): boolean {
    return this.allows('CREATE', caps) && this.allows('ISSUE-TEMP-PASSWORD', caps);
  }
  capabilities() {
    return this.canRead() ? this.http.get<MemberCapabilities>(this.base + '/admin-capabilities') : throwError(denied);
  }
  list(page: number) {
    if (!this.canRead()) return throwError(denied);
    if (!Number.isInteger(page) || page < 1 || page > 1000) return throwError(() => new HttpErrorResponse({ status: 400 }));
    return this.http.get<MemberPage>(this.base + '/members', { params: { page } });
  }
  roleMatrix(id: string) {
    if (!this.canReadRoles() || !validId(id)) return throwError(denied);
    return this.http.get<MemberRoleMatrix>(this.base + '/members/' + encodeURIComponent(id) + '/roles').pipe(map(matrix => {
      if (!matrix || !validId(matrix.userId) || matrix.userId.toLowerCase() !== id.toLowerCase() ||
          typeof matrix.userName !== 'string' || typeof matrix.canEdit !== 'boolean' || !Array.isArray(matrix.roles) ||
          matrix.roles.some(item => !item || !validId(item.id) || typeof item.name !== 'string' ||
            typeof item.isActive !== 'boolean' || typeof item.assigned !== 'boolean') ||
          new Set(matrix.roles.map(item => item.id.toLowerCase())).size !== matrix.roles.length)
        throw new HttpErrorResponse({ status: 400 });
      return matrix;
    }));
  }
  private editableMatrix(matrix: MemberRoleMatrix | null): boolean {
    const session = this.workspace.session();
    return !!matrix && !!session && validId(matrix.userId) && matrix.userId.toLowerCase() !== session.user.id.toLowerCase() &&
      matrix.canEdit === true && typeof matrix.version === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(matrix.version) &&
      Array.isArray(matrix.roles) && matrix.roles.every(role => !!role && validId(role.id) &&
        typeof role.isActive === 'boolean' && typeof role.assigned === 'boolean') &&
      new Set(matrix.roles.map(role => role.id.toLowerCase())).size === matrix.roles.length;
  }
  canEditRoles(matrix: MemberRoleMatrix | null, caps: MemberCapabilities | null): boolean {
    return this.allows('ASSIGN-ROLES', caps) && this.editableMatrix(matrix);
  }
  replaceRoles(matrix: MemberRoleMatrix, ids: string[]) {
    if (!this.editableMatrix(matrix) || !Array.isArray(ids) || ids.length > 256 ||
        ids.some(id => !validId(id)) || new Set(ids.map(id => id.toLowerCase())).size !== ids.length ||
        ids.some(id => !matrix.roles.some(item => item.id.toLowerCase() === id.toLowerCase() && (item.isActive || item.assigned))))
      return throwError(denied);
    const body = { expectedVersion: matrix.version, roleIds: [...ids] };
    return this.mutate('ASSIGN-ROLES', () => this.http.put<{ version: string }>(
      this.base + '/members/' + encodeURIComponent(matrix.userId) + '/roles', body), matrix.userId);
  }
  canTarget(row: MemberRow): boolean {
    const session = this.workspace.session();
    return !!session && validId(row.id) && row.id.toLowerCase() !== session.user.id.toLowerCase() && row.isActive === false && row.lifecycleStatus === 'pending_activation';
  }
  private validStateTarget(row: MemberRow): boolean {
    const session = this.workspace.session();
    return !!row && !!session && validId(row.id) && row.id.toLowerCase() !== session.user.id.toLowerCase() &&
      row.canChangeState === true && typeof row.stateVersion === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(row.stateVersion) &&
      ((row.isActive === true && row.lifecycleStatus === 'active') ||
       (row.isActive === false && row.lifecycleStatus === 'inactive_previously_activated'));
  }
  canChangeState(row: MemberRow, caps: MemberCapabilities | null): boolean {
    return this.validStateTarget(row) && this.allows('CHANGE-STATE', caps);
  }
  changeState(row: MemberRow) {
    if (!this.validStateTarget(row)) return throwError(denied);
    const body = { isActive: !row.isActive, expectedVersion: row.stateVersion };
    return this.mutate('CHANGE-STATE', () => this.http.put<{ id: string; isActive: boolean; version: string }>(
      this.base + '/members/' + encodeURIComponent(row.id) + '/state', body).pipe(map(result => {
        if (!result || !validId(result.id) || result.id.toLowerCase() !== row.id.toLowerCase() ||
            result.isActive !== body.isActive || typeof result.version !== 'string' ||
            !/^[A-Za-z0-9+/]{11}=$/.test(result.version) || result.version === body.expectedVersion)
          throw new HttpErrorResponse({ status: 422 });
        return result;
      })), row.id);
  }
  private mutate<T>(action: Action, send: () => Observable<T>, id?: string, additional?: Action): Observable<T> {
    const previous = this.workspace.session();
    if (!previous || !this.canRead() || !this.workspace.allows('TENANT.MEMBERS.' + action, 'ACTION', route) ||
        (action === 'ASSIGN-ROLES' && !this.canReadRoles()) ||
        (additional !== undefined && !this.workspace.allows('TENANT.MEMBERS.' + additional, 'ACTION', route)) ||
        (id !== undefined && (!validId(id) || id.toLowerCase() === previous.user.id.toLowerCase()))) return throwError(denied);
    return this.workspace.load().pipe(
      switchMap(() => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId)
          return throwError(denied);
        return this.capabilities();
      }),
      switchMap(caps => this.allows(action, caps) && (additional === undefined || this.allows(additional, caps)) ?
        this.bff.csrf() : throwError(denied)),
      switchMap(send),
    );
  }
  private validProfile(profile: MemberProfile, id: string): boolean {
    return !!profile && validId(profile.id) && profile.id.toLowerCase() === id.toLowerCase() &&
      typeof profile.userName === 'string' && (profile.firstName === null || typeof profile.firstName === 'string') &&
      (profile.lastName === null || typeof profile.lastName === 'string') &&
      typeof profile.version === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(profile.version);
  }
  profile(id: string, caps: MemberCapabilities | null) {
    if (!this.allows('UPDATE', caps) || !validId(id) ||
        id.toLowerCase() === this.workspace.session()?.user.id.toLowerCase()) return throwError(denied);
    return this.http.get<MemberProfile>(this.base + '/members/' + encodeURIComponent(id) + '/profile').pipe(map(profile => {
      if (!this.validProfile(profile, id)) throw new HttpErrorResponse({ status: 400 });
      return profile;
    }));
  }
  updateProfile(profile: MemberProfile, value: { firstName: string; lastName: string }) {
    if (!profile || !this.validProfile(profile, profile.id)) return throwError(denied);
    const body = { firstName: value.firstName.trim(), lastName: value.lastName.trim(), expectedVersion: profile.version };
    return this.mutate('UPDATE', () => this.http.put<MemberProfile>(
      this.base + '/members/' + encodeURIComponent(profile.id) + '/profile', body).pipe(map(result => {
        if (!this.validProfile(result, profile.id) || result.userName !== profile.userName ||
            result.firstName !== body.firstName || result.lastName !== body.lastName)
          throw new HttpErrorResponse({ status: 422 });
        return result;
      })), profile.id);
  }
  create(value: MemberWrite) {
    const body: MemberWrite = { userName: value.userName.trim(), email: value.email?.trim() || null,
      firstName: value.firstName.trim(), lastName: value.lastName.trim() };
    return this.mutate('CREATE', () => this.http.post<MemberRow>(this.base + '/members', body));
  }
  createWithInitialPassword(value: MemberWrite) {
    const body: MemberWrite = { userName: value.userName.trim(), email: value.email?.trim() || null,
      firstName: value.firstName.trim(), lastName: value.lastName.trim() };
    return this.mutate('CREATE', () => this.http.post<CreatedWithInitialPassword>(
      this.base + '/members/with-initial-password', body), undefined, 'ISSUE-TEMP-PASSWORD');
  }
  invite(id: string) {
    return this.mutate('INVITE', () => this.http.post<InviteReceipt>(this.base + '/members/' + encodeURIComponent(id) + '/invitations', {}), id);
  }
  issue(id: string) {
    return this.mutate('ISSUE-TEMP-PASSWORD', () => this.http.post<InitialPassword>(this.base + '/members/' + encodeURIComponent(id) + '/temporary-password', {}), id);
  }
}
