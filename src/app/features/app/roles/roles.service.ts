import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface RoleRow { id: string; name: string; description: string | null; isActive: boolean; isOwner: boolean; version: string; }
export interface RolePage { items: RoleRow[]; page: number; hasNext: boolean; totalCount: number; }

@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  canRead(): boolean { return this.workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles'); }
  list(page: number) {
    if (!this.canRead()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    if (!Number.isInteger(page) || page < 1 || page > 1000)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    return this.http.get<RolePage>(environment.apiUrl + '/tenant/workspace/roles', { params: { page } });
  }
}
