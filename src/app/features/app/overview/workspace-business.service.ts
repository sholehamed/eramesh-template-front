import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface BusinessWrite { displayName: string; city: string; address: string; phone: string | null; }
export interface BusinessProfile extends BusinessWrite { tenantId: string; version: string; }
const denied = () => new HttpErrorResponse({ status: 403 });

@Injectable({ providedIn: 'root' })
export class WorkspaceBusinessService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly url = environment.apiUrl + '/tenant/workspace/business/profile';
  canEdit(): boolean { return this.workspace.allows('TENANT.BUSINESS.UPDATE', 'ACTION', '/dashboard/business'); }
  private valid(profile: BusinessProfile, tenant: string): boolean {
    return !!profile && typeof profile.tenantId === 'string' && profile.tenantId.toLowerCase() === tenant.toLowerCase() &&
      typeof profile.displayName === 'string' && typeof profile.city === 'string' && typeof profile.address === 'string' &&
      (profile.phone === null || typeof profile.phone === 'string') &&
      typeof profile.version === 'string' && /^[A-Za-z0-9+/]{11}=$/.test(profile.version);
  }
  read() {
    const session = this.workspace.session();
    if (!session || !this.canEdit()) return throwError(denied);
    return this.http.get<BusinessProfile>(this.url).pipe(map(profile => {
      if (!this.valid(profile, session.context.tenantId)) throw new HttpErrorResponse({ status: 422 });
      return profile;
    }));
  }
  update(profile: BusinessProfile, value: BusinessWrite) {
    const previous = this.workspace.session();
    if (!previous || !this.canEdit() || !this.valid(profile, previous.context.tenantId)) return throwError(denied);
    const body = { displayName: value.displayName.trim(), city: value.city.trim(), address: value.address.trim(),
      phone: value.phone?.trim() || null, expectedVersion: profile.version };
    return this.workspace.load().pipe(
      switchMap(() => {
        const current = this.workspace.session();
        if (!current || current.user.id !== previous.user.id || current.context.tenantId !== previous.context.tenantId ||
            !this.canEdit()) return throwError(denied);
        return this.bff.csrf();
      }),
      switchMap(() => this.http.put<BusinessProfile>(this.url, body)),
      map(result => {
        if (!this.valid(result, previous.context.tenantId) || result.displayName !== body.displayName ||
            result.city !== body.city || result.address !== body.address || result.phone !== body.phone)
          throw new HttpErrorResponse({ status: 422 });
        return result;
      }),
    );
  }
}
