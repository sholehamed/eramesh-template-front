import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export type AuditKind = 'members' | 'groups' | 'roles';
export interface AuditCapabilities { canViewMembers: boolean; canViewMemberAudit: boolean; canViewGroups: boolean; canViewRoles: boolean; canViewGroupAudit: boolean; canViewRoleAudit: boolean; }
export interface AuditEntry {
  id: string; category: string; action: string; occurredAtUtc: string; actorUserId: string; actorUserName?: string | null;
  targetUserId?: string | null; targetUserName?: string | null; roleName?: string | null; roleId?: string | null;
  groupId?: string | null; groupName?: string | null; permissionId?: string | null; permissionCode?: string | null;
  previousName?: string | null; currentName?: string | null; previousActive?: boolean | null; currentActive?: boolean | null;
}
export interface AuditPage { items: AuditEntry[]; pageNumber: number; hasNext: boolean; }
export interface GroupIntegrity { memberLinks: number; roleLinks: number; ownerMemberLinks: number; invalidMemberLinks: number;
  invalidRoleLinks: number; unattributedMemberLinks: number; unattributedRoleLinks: number; }
export interface GroupAuditPage extends AuditPage { groupId: string; groupName: string; integrity: GroupIntegrity; }

export interface RoleAuditPage extends AuditPage { roleId: string; roleName: string; }

const isGuid = (id: unknown): id is string => typeof id === 'string' && id.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const validId = (id: unknown): id is string => isGuid(id) && id !== '00000000-0000-0000-0000-000000000000';
const optionalText = (value: unknown) => value == null || typeof value === 'string';
const optionalGuid = (value: unknown) => value == null || isGuid(value);
const optionalBool = (value: unknown) => value == null || typeof value === 'boolean';
const denied = () => new HttpErrorResponse({ status: 403 });
const invalid = () => new HttpErrorResponse({ status: 400 });

@Injectable({ providedIn: 'root' })
export class WorkspaceAuditService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly base = environment.apiUrl + '/tenant/workspace';
  canRead(kind: AuditKind): boolean {
    return this.workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
      (kind === 'members' || (this.workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
        this.workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles')));
  }
  private allowed(kind: AuditKind, caps: AuditCapabilities | null): boolean {
    return this.canRead(kind) && caps?.canViewMembers === true &&
      (kind === 'members' ? caps.canViewMemberAudit === true :
        caps.canViewGroups === true && caps.canViewRoles === true &&
        (kind === 'groups' ? caps.canViewGroupAudit === true : caps.canViewRoleAudit === true));
  }
  capabilities(kind: AuditKind) {
    return this.canRead(kind) ? this.http.get<AuditCapabilities>(this.base + '/admin-capabilities') : throwError(denied);
  }
  memberPage(memberId: string | null, page: number, caps: AuditCapabilities | null) {
    if (!this.allowed('members', caps) || (memberId !== null && !validId(memberId))) return throwError(denied);
    if (!this.validPage(page)) return throwError(invalid);
    const params: Record<string, string | number> = { page };
    if (memberId !== null) params['memberId'] = memberId;
    return this.http.get<AuditPage>(this.base + '/members/audit', { params }).pipe(map(data => {
      if (!this.validate(data, page, ['member', 'member_role']) || data.items.some(row =>
        !isGuid(row.targetUserId) || (memberId !== null && row.targetUserId.toLowerCase() !== memberId.toLowerCase())))
        throw invalid();
      return data;
    }));
  }
  groupPage(id: string, page: number, caps: AuditCapabilities | null) {
    if (!this.allowed('groups', caps) || !validId(id)) return throwError(denied);
    if (!this.validPage(page)) return throwError(invalid);
    return this.http.get<GroupAuditPage>(this.base + '/groups/' + encodeURIComponent(id) + '/audit', { params: { page } }).pipe(map(data => {
      if (!this.validate(data, page, ['group', 'group_member', 'group_role']) ||
          !validId(data.groupId) || data.groupId.toLowerCase() !== id.toLowerCase() || typeof data.groupName !== 'string' ||
          !data.integrity || !(['memberLinks', 'roleLinks', 'ownerMemberLinks', 'invalidMemberLinks', 'invalidRoleLinks',
            'unattributedMemberLinks', 'unattributedRoleLinks'] as const).every(key =>
              Number.isInteger(data.integrity[key]) && data.integrity[key] >= 0))
        throw invalid();
      return data;
    }));
  }
  rolePage(id: string, page: number, caps: AuditCapabilities | null) {
    if (!this.allowed('roles', caps) || !validId(id)) return throwError(denied);
    if (!this.validPage(page)) return throwError(invalid);
    return this.http.get<RoleAuditPage>(this.base + '/roles/' + encodeURIComponent(id) + '/audit', { params: { page } }).pipe(map(data => {
      if (!this.validate(data, page, ['role', 'role_permission', 'member_role', 'group_role']) ||
          !validId(data.roleId) || data.roleId.toLowerCase() !== id.toLowerCase() || typeof data.roleName !== 'string' ||
          data.items.some(row => (row.category === 'role_permission' && (!isGuid(row.permissionId) || typeof row.permissionCode !== 'string')) ||
            (row.category === 'member_role' && !isGuid(row.targetUserId)) || (row.category === 'group_role' && !isGuid(row.groupId))))
        throw invalid();
      return data;
    }));
  }
  private validPage(page: number): boolean { return Number.isInteger(page) && page >= 1 && page <= 1000; }
  private validate(data: AuditPage, page: number, categories: string[]): boolean {
    return !!data && data.pageNumber === page && typeof data.hasNext === 'boolean' && Array.isArray(data.items) &&
      data.items.length <= 20 && (!data.hasNext || data.items.length === 20) &&
      data.items.every(row => !!row && validId(row.id) && categories.includes(row.category) &&
        typeof row.action === 'string' && row.action.length > 0 && typeof row.occurredAtUtc === 'string' &&
        /(?:Z|\+00:00)$/.test(row.occurredAtUtc) && Number.isFinite(Date.parse(row.occurredAtUtc)) &&
        isGuid(row.actorUserId) && optionalText(row.actorUserName) && optionalGuid(row.targetUserId) &&
        optionalText(row.targetUserName) && optionalGuid(row.roleId) && optionalText(row.roleName) &&
        optionalGuid(row.groupId) && optionalText(row.groupName) && optionalGuid(row.permissionId) && optionalText(row.permissionCode) &&
        optionalText(row.previousName) && optionalText(row.currentName) &&
        optionalBool(row.previousActive) && optionalBool(row.currentActive)) &&
      new Set(data.items.map(row => row.category + ':' + row.id.toLowerCase())).size === data.items.length;
  }
}
