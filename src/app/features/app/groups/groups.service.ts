import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';

export interface GroupRow { id: string; name: string; description: string | null; isActive: boolean; version: string; canModify?: boolean; }
export interface GroupPage { items: GroupRow[]; page: number; hasNext: boolean; totalCount: number; }
export interface GroupWrite { name: string; description: string | null; }
export interface GroupCapabilities { canViewGroups: boolean; canCreateGroups: boolean; canUpdateGroups: boolean; canChangeGroupState: boolean; }
type Action = 'CREATE' | 'UPDATE' | 'CHANGE-STATE';
const keys: Record<Action, keyof GroupCapabilities> = { CREATE: 'canCreateGroups', UPDATE: 'canUpdateGroups', 'CHANGE-STATE': 'canChangeGroupState' };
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
  hasAction(action: Action): boolean { return this.canRead() && this.workspace.allows('TENANT.GROUPS.' + action, 'ACTION', route); }
  allows(action: Action, caps: GroupCapabilities | null): boolean {
    return this.hasAction(action) && caps?.canViewGroups === true && caps[keys[action]] === true;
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
