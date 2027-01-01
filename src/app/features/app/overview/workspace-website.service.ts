import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { brandEndpoint, TenantBrandState, TenantBrandSlot, validTenantBrand } from '../../../shared/services/product-configuration.service';
import { WebsiteContent, validWebsiteContent } from '../../public/public-website.service';

export interface WebsiteEditor {
  tenantId: string; version: string; draft: WebsiteContent | null; published: WebsiteContent | null;
}

@Injectable({ providedIn: 'root' })
export class WorkspaceWebsiteService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly url = environment.apiUrl + '/tenant/workspace/business/website';

  private canManage(): boolean {
    return this.workspace.allows('TENANT.WEBSITE.MANAGE', 'ACTION', '/dashboard/business');
  }
  private validate(value: WebsiteEditor, tenant: string): WebsiteEditor {
    if (!value || typeof value.tenantId !== 'string' || value.tenantId.toLowerCase() !== tenant.toLowerCase() ||
      !/^[A-Za-z0-9+/]{11}=$/.test(value.version) ||
      !(value.draft === null || validWebsiteContent(value.draft)) ||
      !(value.published === null || validWebsiteContent(value.published))) throw new HttpErrorResponse({ status: 422 });
    return value;
  }
  read() {
    const session = this.workspace.session();
    if (!session || !this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.http.get<WebsiteEditor>(this.url).pipe(map(value => this.validate(value, session.context.tenantId)));
  }
  readBrand() {
    if (!this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.http.get<TenantBrandState>(brandEndpoint).pipe(map(value => {
      if (!validTenantBrand(value)) throw new HttpErrorResponse({ status: 422 });
      return value;
    }));
  }
  previewBrand(slot: TenantBrandSlot) {
    return this.http.get(brandEndpoint + '/' + slot, { responseType: 'blob' });
  }
  changeBrand(slot: TenantBrandSlot, expected: string | null, file: File | null) {
    const before = this.workspace.session();
    if (!before || !this.canManage()) return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.workspace.load().pipe(
      switchMap(() => {
        const after = this.workspace.session();
        if (!after || after.user.id !== before.user.id || after.context.tenantId !== before.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        return this.bff.csrf();
      }),
      switchMap(() => {
        const url = this.url + '/brand/' + slot;
        const headers = new HttpHeaders({ 'If-Match': '"' + (expected ?? 'none') + '"' });
        return file ? this.http.put<TenantBrandState>(url, file, { headers: headers.set('Content-Type', file.type) }) :
          this.http.delete<TenantBrandState>(url, { headers });
      }),
      map(value => {
        if (!validTenantBrand(value)) throw new HttpErrorResponse({ status: 422 });
        return value;
      }),
    );
  }
  change(current: WebsiteEditor, action: 'save' | 'publish' | 'unpublish', content: WebsiteContent | null) {
    const before = this.workspace.session();
    if (!before || !this.canManage() || current.tenantId.toLowerCase() !== before.context.tenantId.toLowerCase())
      return throwError(() => new HttpErrorResponse({ status: 403 }));
    return this.workspace.load().pipe(
      switchMap(() => {
        const after = this.workspace.session();
        if (!after || after.user.id !== before.user.id || after.context.tenantId !== before.context.tenantId || !this.canManage())
          return throwError(() => new HttpErrorResponse({ status: 403 }));
        return this.bff.csrf();
      }),
      switchMap(() => this.http.put<WebsiteEditor>(this.url, { action, expectedVersion: current.version, content })),
      map(value => this.validate(value, before.context.tenantId)),
    );
  }
}
