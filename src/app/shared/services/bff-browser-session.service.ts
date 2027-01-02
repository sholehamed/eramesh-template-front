import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TenantBrowserSession {
  authenticated: true;
  user: { id: string; username: string | null; displayName: string | null };
  context: { type: 'tenant'; tenantId: string; tenantSlug: string };
}

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable({ providedIn: 'root' })
export class BffBrowserSessionService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  readonly tenantLoginUrl = environment.bffUrl + '/auth/login?login_context=tenant&returnUrl=%2Fdashboard';

  // Full browser navigation is required for the OIDC challenge. Replacing the
  // intermediate entry avoids returning to it from the browser back button.
  startTenantLogin(): void {
    this.document.defaultView?.location.replace(this.tenantLoginUrl);
  }

  readTenantSession(): Observable<TenantBrowserSession> {
    return this.http.get<TenantBrowserSession>(environment.bffUrl + '/session').pipe(map(session => {
      if (session?.authenticated !== true || session.context?.type !== 'tenant' ||
          typeof session.user?.id !== 'string' || !guid.test(session.user.id) ||
          typeof session.context.tenantId !== 'string' || !guid.test(session.context.tenantId) ||
          typeof session.context.tenantSlug !== 'string' ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(session.context.tenantSlug)) {
        throw new HttpErrorResponse({ status: 403, statusText: 'Invalid workspace session' });
      }
      return session;
    }));
  }

  csrf(): Observable<void> {
    return this.http.get<void>(environment.bffUrl + '/auth/csrf');
  }

  logoutAll(stillCurrent: () => boolean): Observable<void> {
    const denied = () => new HttpErrorResponse({ status: 403 });
    if (!stillCurrent()) return throwError(denied);
    return this.csrf().pipe(
      switchMap(() => stillCurrent() ?
        this.http.post<void>(environment.bffUrl + '/auth/logout-all', {}, { observe: 'response' }) :
        throwError(denied)),
      map(response => {
        if (!stillCurrent()) throw denied();
        if (response.status !== 204) throw new HttpErrorResponse({ status: 502 });
      }),
    );
  }

  logout(): Observable<void> {
    // Angular's existing same-origin XSRF interceptor reads XSRF-TOKEN.
    // No browser access/refresh token or manually constructed header is used.
    return this.csrf().pipe(switchMap(() => this.http.post<void>(environment.bffUrl + '/auth/logout', {})));
  }
}
