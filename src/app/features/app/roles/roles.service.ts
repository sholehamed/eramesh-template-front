import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';

export interface RoleRow { id: string; name: string; description: string | null; isActive: boolean; isOwner: boolean; version: string; canModify?: boolean; }
export interface RolePage { items: RoleRow[]; page: number; hasNext: boolean; totalCount: number; }
export interface RoleWrite { name: string; description: string | null; }
export interface RoleCapabilities { canViewRoles: boolean; canCreateRoles: boolean; canUpdateRoles: boolean; canChangeRoleState: boolean; canAssignRolePermissions: boolean; canViewMembers?: boolean; canViewGroups?: boolean; canViewRoleAudit?: boolean; }
export interface RolePermissionItem { code: string; name: string; kind: 'PAGE' | 'ACTION'; route: string; registered: boolean; granted: boolean; }
export interface RolePermissionMatrix { roleId: string; roleName: string; permissions: RolePermissionItem[]; version: string; canEdit: boolean; }
type Action = 'CREATE' | 'UPDATE' | 'CHANGE-STATE' | 'ASSIGN-PERMISSIONS';
const keys: Record<Action, keyof RoleCapabilities> = { CREATE: 'canCreateRoles', UPDATE: 'canUpdateRoles', 'CHANGE-STATE': 'canChangeRoleState', 'ASSIGN-PERMISSIONS': 'canAssignRolePermissions' };
const route = '/dashboard/roles';
const validId = (id: string) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && id.length === 36 && id !== '00000000-0000-0000-0000-000000000000';
const denied = () => new HttpErrorResponse({ status: 403 });
const versionValid = (v: string) => typeof v === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(v);

@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly base = environment.apiUrl + '/tenant/workspace';
  canRead(): boolean { return this.workspace.allows('TENANT.ROLES.READ', 'PAGE', route); }
  canViewAudit(caps: RoleCapabilities | null): boolean {
    return this.canRead() && this.workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
      this.workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
      caps?.canViewRoles === true && caps.canViewMembers === true && caps.canViewGroups === true && caps.canViewRoleAudit === true;
  }
  hasAction(action: Action): boolean { return this.canRead() && this.workspace.allows('TENANT.ROLES.' + action, 'ACTION', route); }
  allows(action: Action, caps: RoleCapabilities | null): boolean {
    return this.hasAction(action) && caps?.canViewRoles === true && caps[keys[action]] === true;
  }
  capabilities() {
    return this.canRead() ? this.http.get<RoleCapabilities>(this.base + '/admin-capabilities') : throwError(denied);
  }
  list(page: number) {
    if (!this.canRead()) return throwError(denied);
    if (!Number.isInteger(page) || page < 1 || page > 1000)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    return this.http.get<RolePage>(this.base + '/roles', { params: { page } });
  }
  detail(id: string) {
    if (!this.canRead() || !validId(id)) return throwError(denied);
    return this.http.get<RolePage>(this.base + '/roles', { params: { page: 1, roleId: id } }).pipe(map(result => {
      const row = result?.items?.[0];
      if (!row || result.items.length !== 1 || result.totalCount !== 1 || result.page !== 1 ||
          row.id?.toLowerCase() !== id.toLowerCase() || typeof row.name !== 'string' ||
          typeof row.isOwner !== 'boolean' || typeof row.isActive !== 'boolean')
        throw new HttpErrorResponse({ status: 404 });
      return row;
    }));
  }
  permissionMatrix(id: string) {
    if (!this.canRead() || !validId(id)) return throwError(denied);
    return this.http.get<RolePermissionMatrix>(this.base + '/roles/' + encodeURIComponent(id) + '/permissions').pipe(map(matrix => {
      if (!matrix || typeof matrix.roleId !== 'string' || matrix.roleId.toLowerCase() !== id.toLowerCase() ||
          typeof matrix.roleName !== 'string' || typeof matrix.canEdit !== 'boolean' || !Array.isArray(matrix.permissions) ||
          matrix.permissions.length === 0 || matrix.permissions.some(item => !item ||
            typeof item.code !== 'string' || !item.code.startsWith('TENANT.') || typeof item.name !== 'string' ||
            (item.kind !== 'PAGE' && item.kind !== 'ACTION') || typeof item.route !== 'string' ||
            typeof item.registered !== 'boolean' || typeof item.granted !== 'boolean') ||
          new Set(matrix.permissions.map(item => item.code)).size !== matrix.permissions.length)
        throw new HttpErrorResponse({ status: 400 });
      return matrix;
    }));
  }
  canEditPermissions(matrix: RolePermissionMatrix | null, caps: RoleCapabilities | null): boolean {
    return this.allows('ASSIGN-PERMISSIONS', caps) && this.editableMatrix(matrix);
  }
  private editableMatrix(matrix: RolePermissionMatrix | null): boolean {
    return !!matrix && validId(matrix.roleId) && matrix.canEdit === true && versionValid(matrix.version) &&
      Array.isArray(matrix.permissions) && matrix.permissions.length > 0 &&
      matrix.permissions.every(item => item.registered === true) &&
      new Set(matrix.permissions.map(item => item.code)).size === matrix.permissions.length;
  }
  replacePermissions(matrix: RolePermissionMatrix, codes: string[]) {
    if (!this.editableMatrix(matrix) || !Array.isArray(codes) ||
        new Set(codes).size !== codes.length || codes.some(code => !matrix.permissions.some(item => item.code === code)))
      return throwError(denied);
    const body = { expectedVersion: matrix.version, codes: [...codes] };
    return this.mutate('ASSIGN-PERMISSIONS', () => this.http.put<{ version: string }>(
      this.base + '/roles/' + encodeURIComponent(matrix.roleId) + '/permissions', body));
  }
  canTarget(row: RoleRow | null): boolean {
    return !!row && validId(row.id) && row.isOwner === false && row.canModify === true && versionValid(row.version);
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
  save(value: RoleWrite, row?: RoleRow) {
    const body = { name: value.name.trim(), description: value.description?.trim() || null };
    if (row === undefined) return this.mutate('CREATE', () => this.http.post<RoleRow>(this.base + '/roles', body));
    if (!this.canTarget(row)) return throwError(denied);
    return this.mutate('UPDATE', () => this.http.put<RoleRow>(this.base + '/roles/' + encodeURIComponent(row.id),
      { ...body, expectedVersion: row.version }));
  }
  changeState(row: RoleRow, isActive: boolean) {
    if (!this.canTarget(row) || typeof isActive !== 'boolean') return throwError(denied);
    return this.mutate('CHANGE-STATE', () => this.http.patch<RoleRow>(this.base + '/roles/' + encodeURIComponent(row.id) + '/state',
      { isActive, expectedVersion: row.version }));
  }
}
