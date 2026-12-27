import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface BranchWrite { name: string; city: string; address: string; phone: string | null; }
export interface WorkspaceBranch extends BranchWrite { id: string; isMain: boolean; }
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
  save(value: BranchWrite, id?: string) {
    // Whitelist the four editable fields. Never send tenant, main designation or browser tokens.
    const request: BranchWrite = { name: value.name.trim(), city: value.city.trim(), address: value.address.trim(),
      phone: value.phone?.trim() || null };
    if (id !== undefined && !branchIdValid(id)) return throwError(() => new HttpErrorResponse({ status: 400 }));
    const previous = this.workspace.session();
    if (!previous || !this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.workspace.load().pipe(
      switchMap(() => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        return this.bff.csrf();
      }),
      switchMap(() => id === undefined ? this.http.post<WorkspaceBranch>(this.base, request) :
        this.http.put<WorkspaceBranch>(this.base + '/' + encodeURIComponent(id), request)),
    );
  }
}
