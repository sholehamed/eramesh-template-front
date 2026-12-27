import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';

export interface GroupRow { id: string; name: string; description: string | null; isActive: boolean; version: string; canModify?: boolean; }
export interface GroupPage { items: GroupRow[]; page: number; hasNext: boolean; totalCount: number; }
export interface GroupWrite { name: string; description: string | null; }
export interface GroupCapabilities { canViewGroups: boolean; canCreateGroups: boolean; canUpdateGroups: boolean; canChangeGroupState: boolean; canViewMembers: boolean; canAssignGroupMembers: boolean; canViewRoles: boolean; canAssignGroupRoles: boolean; canViewGroupAudit?: boolean; }
export interface GroupMemberItem { id: string; userName: string; assigned: boolean; }
export interface GroupRoleItem { id: string; name: string; isActive: boolean; assigned: boolean; }
interface GroupAssignmentPage<T> { groupId: string; groupName: string; version: string; groupIsActive: boolean; canEdit: boolean; items: T[]; page: number; hasNext: boolean; totalCount: number; }
export type GroupMembersPage = GroupAssignmentPage<GroupMemberItem>;
export type GroupRolesPage = GroupAssignmentPage<GroupRoleItem>;
type Action = 'CREATE' | 'UPDATE' | 'CHANGE-STATE' | 'ASSIGN-MEMBERS' | 'ASSIGN-ROLES';
const keys: Record<Action, keyof GroupCapabilities> = { CREATE: 'canCreateGroups', UPDATE: 'canUpdateGroups', 'CHANGE-STATE': 'canChangeGroupState', 'ASSIGN-MEMBERS': 'canAssignGroupMembers', 'ASSIGN-ROLES': 'canAssignGroupRoles' };
const route = '/dashboard/groups';
const validId = (id: string) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && id.length === 36 && id !== '00000000-0000-0000-0000-000000000000';
const denied = () => new HttpErrorResponse({ status: 403 });
const versionValid = (v: string) => typeof v === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(v);

@Injectable({ providedIn: 'root' })
export class GroupsService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly base = environment.apiUrl + '/tenant/workspace';
  canRead(): boolean { return this.workspace.allows('TENANT.GROUPS.READ', 'PAGE', route); }
  canReadMembers(): boolean {
    return this.canRead() && this.workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members');
  }
  canReadRoles(): boolean {
    return this.canRead() && this.workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles');
  }
  canViewAudit(caps: GroupCapabilities | null): boolean {
    return this.canReadMembers() && this.canReadRoles() && caps?.canViewGroups === true &&
      caps.canViewMembers === true && caps.canViewRoles === true && caps.canViewGroupAudit === true;
  }
  hasAction(action: Action): boolean {
    return this.canRead() && this.workspace.allows('TENANT.GROUPS.' + action, 'ACTION', route) &&
      (action !== 'ASSIGN-MEMBERS' || this.canReadMembers()) &&
      (action !== 'ASSIGN-ROLES' || this.canReadRoles());
  }
  allows(action: Action, caps: GroupCapabilities | null): boolean {
    return this.hasAction(action) && caps?.canViewGroups === true && caps[keys[action]] === true &&
      (action !== 'ASSIGN-MEMBERS' || caps.canViewMembers === true) &&
      (action !== 'ASSIGN-ROLES' || caps.canViewRoles === true);
  }
  capabilities() {
    return this.canRead() ? this.http.get<GroupCapabilities>(this.base + '/admin-capabilities') : throwError(denied);
  }
  list(page: number) {
    if (!this.canRead()) return throwError(denied);
    if (!Number.isInteger(page) || page < 1 || page > 1000)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    return this.http.get<GroupPage>(this.base + '/groups', { params: { page } });
  }
  detail(id: string) {
    if (!this.canRead() || !validId(id)) return throwError(denied);
    return this.http.get<GroupPage>(this.base + '/groups', { params: { page: 1, groupId: id } }).pipe(map(result => {
      const row = result?.items?.[0];
      if (!row || result.items.length !== 1 || result.totalCount !== 1 || result.page !== 1 ||
          typeof row.id !== 'string' || row.id.toLowerCase() !== id.toLowerCase() || typeof row.name !== 'string' ||
          typeof row.isActive !== 'boolean')
        throw new HttpErrorResponse({ status: 404 });
      return row;
    }));
  }
  memberPage(id: string, page: number) {
    if (!this.canReadMembers()) return throwError(denied);
    return this.assignmentPage<GroupMemberItem>(id, page, 'members',
      item => typeof item.userName === 'string');
  }
  rolePage(id: string, page: number) {
    if (!this.canReadRoles()) return throwError(denied);
    return this.assignmentPage<GroupRoleItem>(id, page, 'roles',
      item => typeof item.name === 'string' && typeof item.isActive === 'boolean');
  }
  private assignmentPage<T extends { id: string; assigned: boolean }>(
    id: string, page: number, kind: 'members' | 'roles', validItem: (item: T) => boolean) {
    if (!validId(id)) return throwError(denied);
    if (!Number.isInteger(page) || page < 1 || page > 1000)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    return this.http.get<GroupAssignmentPage<T>>(this.base + '/groups/' + encodeURIComponent(id) + '/' + kind, { params: { page } }).pipe(map(data => {
      if (!data || !validId(data.groupId) || data.groupId.toLowerCase() !== id.toLowerCase() ||
          typeof data.groupName !== 'string' || typeof data.groupIsActive !== 'boolean' ||
          typeof data.canEdit !== 'boolean' || data.page !== page || typeof data.hasNext !== 'boolean' ||
          !Number.isInteger(data.totalCount) || data.totalCount < 0 ||
          !Array.isArray(data.items) || data.items.length > 20 ||
          data.items.some(item => !item || !validId(item.id) || typeof item.assigned !== 'boolean' || !validItem(item)) ||
          new Set(data.items.map(item => item.id.toLowerCase())).size !== data.items.length)
        throw new HttpErrorResponse({ status: 400 });
      return data;
    }));
  }
  private assignmentTarget<T extends { id: string; assigned: boolean }>(
    data: GroupAssignmentPage<T> | null, id: string, assigned: boolean): boolean {
    return !!data && !!this.workspace.session() && validId(data.groupId) && validId(id) &&
      data.canEdit === true && versionValid(data.version) && typeof assigned === 'boolean' &&
      (assigned === false || data.groupIsActive === true) &&
      Array.isArray(data.items) && data.items.every(item => !!item && validId(item.id) && typeof item.assigned === 'boolean') &&
      data.items.filter(item => item.id.toLowerCase() === id.toLowerCase()).length === 1 &&
      data.items.some(item => item.id.toLowerCase() === id.toLowerCase() && item.assigned === !assigned);
  }
  private memberTarget(data: GroupMembersPage | null, id: string, assigned: boolean): boolean {
    const actor = this.workspace.session()?.user.id;
    return !!actor && validId(id) && id.toLowerCase() !== actor.toLowerCase() &&
      this.assignmentTarget(data, id, assigned);
  }
  private roleTarget(data: GroupRolesPage | null, id: string, assigned: boolean): boolean {
    return this.assignmentTarget(data, id, assigned) && !!data &&
      data.items.some(item => item.id.toLowerCase() === id.toLowerCase() &&
        typeof item.isActive === 'boolean' && (!assigned || item.isActive === true));
  }
  canChangeRole(data: GroupRolesPage | null, id: string, assigned: boolean, caps: GroupCapabilities | null): boolean {
    return this.allows('ASSIGN-ROLES', caps) && this.roleTarget(data, id, assigned);
  }
  changeRole(data: GroupRolesPage, id: string, assigned: boolean) {
    if (!this.roleTarget(data, id, assigned)) return throwError(denied);
    return this.mutate('ASSIGN-ROLES', () => this.http.put<{ version: string }>(
      this.base + '/groups/' + encodeURIComponent(data.groupId) + '/roles/' + encodeURIComponent(id),
      { assigned, expectedVersion: data.version }));
  }
  canChangeMember(data: GroupMembersPage | null, id: string, assigned: boolean, caps: GroupCapabilities | null): boolean {
    return this.allows('ASSIGN-MEMBERS', caps) && this.memberTarget(data, id, assigned);
  }
  changeMember(data: GroupMembersPage, id: string, assigned: boolean) {
    if (!this.memberTarget(data, id, assigned)) return throwError(denied);
    return this.mutate('ASSIGN-MEMBERS', () => this.http.put<{ version: string }>(
      this.base + '/groups/' + encodeURIComponent(data.groupId) + '/members/' + encodeURIComponent(id),
      { assigned, expectedVersion: data.version }));
  }
  canTarget(row: GroupRow | null): boolean {
    return !!row && validId(row.id) && row.canModify === true && versionValid(row.version);
  }
  private mutate<T>(action: Action, send: () => Observable<T>): Observable<T> {
    const previous = this.workspace.session();
    if (!previous || !this.hasAction(action)) return throwError(denied);
    return this.workspace.load().pipe(switchMap(() => {
      const current = this.workspace.session();
      if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId)
        return throwError(denied);
      return this.capabilities();
    }), switchMap(caps => this.allows(action, caps) ? this.bff.csrf() : throwError(denied)), switchMap(send));
  }
  save(value: GroupWrite, row?: GroupRow) {
    const body = { name: value.name.trim(), description: value.description?.trim() || null };
    if (row === undefined) return this.mutate('CREATE', () => this.http.post<GroupRow>(this.base + '/groups', body));
    if (!this.canTarget(row)) return throwError(denied);
    return this.mutate('UPDATE', () => this.http.put<GroupRow>(this.base + '/groups/' + encodeURIComponent(row.id),
      { ...body, expectedVersion: row.version }));
  }
  changeState(row: GroupRow, isActive: boolean) {
    if (!this.canTarget(row) || typeof isActive !== 'boolean') return throwError(denied);
    return this.mutate('CHANGE-STATE', () => this.http.patch<GroupRow>(this.base + '/groups/' + encodeURIComponent(row.id) + '/state',
      { isActive, expectedVersion: row.version }));
  }
}
