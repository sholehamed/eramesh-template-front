import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface BranchMember { id: string; userName: string; isActive: boolean; assigned: boolean; }
export interface BranchMemberPage { branchId: string; branchName: string; version: string; items: BranchMember[];
  page: number; totalCount: number; hasNext: boolean; }
export interface ScopedBranchMemberPage extends BranchMemberPage { actorId: string; tenantId: string; }
export interface BranchWrite { name: string; city: string; address: string; phone: string | null; }
export interface WorkspaceBranch extends BranchWrite { id: string; isMain: boolean; version?: string | null; }
export interface BranchPage { items: WorkspaceBranch[]; page: number; hasNext: boolean; totalCount: number; }
export interface MainBranchSnapshot { id: string; name: string; version: string; }
export interface MainBranchPreview { currentMain: MainBranchSnapshot; target: MainBranchSnapshot; }
export interface MainBranchChange extends MainBranchPreview { actorId: string; tenantId: string; }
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
  canChangeMain(): boolean { return this.workspace.allows('TENANT.BRANCHES.CHANGE-MAIN', 'ACTION', branchRoute); }
  canAssignMembers(): boolean {
    return this.workspace.allows('TENANT.BRANCHES.ASSIGN-MEMBERS', 'ACTION', branchRoute) &&
      this.workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members');
  }
  memberPage(id: string, page: number) {
    if (!branchIdValid(id) || !Number.isInteger(page) || page < 1 || page > 1000)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canAssignMembers()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    const actorId = previous.user.id, tenantId = previous.context.tenantId;
    return this.http.get<BranchMemberPage>(this.base + '/' + encodeURIComponent(id) + '/members', { params: { page } }).pipe(
      switchMap(result => {
        const current = this.workspace.session();
        if (!current || current.user.id !== actorId || current.context.tenantId !== tenantId || !this.canAssignMembers())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        if (!result || typeof result.branchId !== 'string' || result.branchId.toLowerCase() !== id.toLowerCase() ||
            typeof result.branchName !== 'string' || !branchVersionValid(result.version) ||
            !Array.isArray(result.items) || result.items.length > 20 || result.page !== page ||
            !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
            result.hasNext !== (page * 20 < result.totalCount) ||
            result.items.some(row => !row || typeof row.id !== 'string' || !branchIdValid(row.id) ||
              typeof row.userName !== 'string' || typeof row.isActive !== 'boolean' || typeof row.assigned !== 'boolean') ||
            new Set(result.items.map(row => row.id.toLowerCase())).size !== result.items.length)
          return throwError(() => new HttpErrorResponse({ status: 502 }));
        return of({ ...result, actorId, tenantId });
      }),
    );
  }
  changeMember(page: ScopedBranchMemberPage, id: string, assigned: boolean) {
    if (!branchIdValid(page.branchId) || !branchIdValid(id) || !branchVersionValid(page.version) ||
        typeof assigned !== 'boolean' || !page.items.some(row => row.id === id && row.assigned !== assigned))
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    const eligible = () => {
      const current = this.workspace.session();
      return !!current && current.user.id === page.actorId && current.context.tenantId === page.tenantId && this.canAssignMembers();
    };
    if (!eligible()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.workspace.load().pipe(
      switchMap(() => eligible() ? this.bff.csrf() : throwError(() => new HttpErrorResponse({ status: 403 }))),
      switchMap(() => eligible() ? this.http.put<{ version: string }>(this.base + '/' + encodeURIComponent(page.branchId) +
        '/members/' + encodeURIComponent(id), { assigned, expectedVersion: page.version }) :
        throwError(() => new HttpErrorResponse({ status: 403 }))),
      switchMap(result => !eligible() ? throwError(() => new HttpErrorResponse({ status: 403 })) :
        result && branchVersionValid(result.version) ? of(result) : throwError(() => new HttpErrorResponse({ status: 502 }))),
    );
  }
  private validSnapshot(row: MainBranchSnapshot): boolean {
    return !!row && typeof row.id === 'string' && branchIdValid(row.id) &&
      typeof row.name === 'string' && !!row.name.trim() && branchVersionValid(row.version);
  }
  private validPreview(preview: MainBranchPreview, id: string): boolean {
    return !!preview && this.validSnapshot(preview.target) && this.validSnapshot(preview.currentMain) &&
      preview.target.id.toLowerCase() === id.toLowerCase() &&
      preview.currentMain.id.toLowerCase() !== preview.target.id.toLowerCase();
  }
  previewMain(id: string) {
    if (!branchIdValid(id)) return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canChangeMain()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    const actor = previous.user.id, tenant = previous.context.tenantId;
    return this.http.get<MainBranchPreview>(this.base + '/' + encodeURIComponent(id) + '/main-change').pipe(
      switchMap(preview => {
        const current = this.workspace.session();
        if (!current || current.user.id !== actor || current.context.tenantId !== tenant || !this.canChangeMain())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        if (!this.validPreview(preview, id)) return throwError(() => new HttpErrorResponse({ status: 502 }));
        return of({ ...preview, actorId: actor, tenantId: tenant });
      }),
    );
  }
  changeMain(id: string, preview: MainBranchChange) {
    if (!branchIdValid(id) || !this.validPreview(preview, id))
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canChangeMain() || previous.user.id !== preview.actorId ||
        previous.context.tenantId !== preview.tenantId) return throwError(() => new HttpErrorResponse({ status: 403 }));
    const actor = previous.user.id, tenant = previous.context.tenantId;
    const eligible = () => {
      const current = this.workspace.session();
      return !!current && current.user.id === actor && current.context.tenantId === tenant && this.canChangeMain();
    };
    const body = { expectedMainId: preview.currentMain.id, expectedMainVersion: preview.currentMain.version,
      expectedTargetVersion: preview.target.version };
    return this.workspace.load().pipe(
      switchMap(() => eligible() ? this.bff.csrf() : throwError(() => new HttpErrorResponse({ status: 403 }))),
      switchMap(() => eligible() ? this.http.put<MainBranchSnapshot>(this.base + '/' + encodeURIComponent(id) + '/main-change', body) :
        throwError(() => new HttpErrorResponse({ status: 403 }))),
      switchMap(result => {
        if (!eligible()) return throwError(() => new HttpErrorResponse({ status: 403 }));
        if (!this.validSnapshot(result) || result.id.toLowerCase() !== id.toLowerCase() ||
            result.version === preview.target.version)
          return throwError(() => new HttpErrorResponse({ status: 502 }));
        // Main branch is also shown in the shared workspace summary.
        return this.workspace.load().pipe(switchMap(() => {
          const current = this.workspace.session();
          return current && current.user.id === actor && current.context.tenantId === tenant ? of(result) :
            throwError(() => new HttpErrorResponse({ status: 403 }));
        }));
      }),
    );
  }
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
