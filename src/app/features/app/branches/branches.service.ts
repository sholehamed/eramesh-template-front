import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface BranchWrite { name: string; city: string; address: string; phone: string | null; }
export interface WorkspaceBranch extends BranchWrite { id: string; isMain: boolean; version?: string | null; }
export interface BranchPage { items: WorkspaceBranch[]; page: number; hasNext: boolean; totalCount: number; }
export const branchVersionValid = (version: unknown): version is string =>
  typeof version === 'string' && /^[A-Za-z0-9+/]{10}[AEIMQUYcgkosw048]=$/.test(version) && version.length === 12;
export const branchManage = 'TENANT.BRANCHES.MANAGE';
const branchRoute = '/dashboard/branches';
export const branchIdValid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && id.length === 36 && id !== '00000000-0000-0000-0000-000000000000';

@Injectable({ providedIn: 'root' })
export class BranchesService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly base = environment.apiUrl + '/tenant/workspace/branches';
  canManage(): boolean { return this.workspace.allows(branchManage, 'ACTION', branchRoute); }
  list() { return this.http.get<WorkspaceBranch[]>(this.base); }
  page(page: number, pageSize: number, search: string) {
    const term = search.trim();
    if (!Number.isInteger(page) || page < 1 || page > 2147483647 || ![10, 25, 50].includes(pageSize) || term.length > 120)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous) return throwError(() => new HttpErrorResponse({ status: 403 }));
    const actorId = previous.user.id, tenantId = previous.context.tenantId;
    return this.http.get<BranchPage>(this.base + '/paged', { params: { page, pageSize, search: term } }).pipe(
      switchMap(result => {
        const current = this.workspace.session();
        if (!current || current.user.id !== actorId || current.context.tenantId !== tenantId)
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        if (!result || !Array.isArray(result.items) || result.items.length > pageSize ||
            !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
            result.page !== Math.min(page, Math.max(1, Math.ceil(result.totalCount / pageSize))) ||
            result.hasNext !== (result.page < Math.max(1, Math.ceil(result.totalCount / pageSize))) ||
            result.items.some(row => !row || typeof row.id !== 'string' || !branchIdValid(row.id)))
          return throwError(() => new HttpErrorResponse({ status: 502 }));
        return of(result);
      }),
    );
  }
  detail(id: string) {
    if (!branchIdValid(id)) return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.http.get<WorkspaceBranch>(this.base + '/' + encodeURIComponent(id)).pipe(
      switchMap(row => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        if (!row || typeof row.id !== 'string' || row.id.toLowerCase() !== id.toLowerCase() || !branchVersionValid(row.version))
          return throwError(() => new HttpErrorResponse({ status: 502 }));
        return of(row);
      }),
    );
  }
  save(value: BranchWrite, id?: string, expectedVersion?: string) {
    // Whitelist the four editable fields. Never send tenant, main designation or browser tokens.
    const request: BranchWrite = { name: value.name.trim(), city: value.city.trim(), address: value.address.trim(),
      phone: value.phone?.trim() || null };
    if (id !== undefined && (!branchIdValid(id) || !branchVersionValid(expectedVersion))) return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.workspace.load().pipe(
      switchMap(() => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        return this.bff.csrf();
      }),
      switchMap(() => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        return id === undefined ? this.http.post<WorkspaceBranch>(this.base, request) :
          this.http.put<WorkspaceBranch>(this.base + '/' + encodeURIComponent(id), { ...request, expectedVersion });
      }),
    );
  }
}
