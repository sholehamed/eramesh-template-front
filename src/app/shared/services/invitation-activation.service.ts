import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface InvitationActivationRequest {
  tenantSlug: string;
  token: string;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class InvitationActivationService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  // Never write a credential into local/session storage, router state or logs.
  private captured: string | null = null;

  captureFromLocation(): void {
    const browser = this.document.defaultView;
    if (!browser || browser.location.pathname !== '/auth/activate') return;
    this.captured = null;
    const token = /^#token=([A-F0-9]{64})$/.exec(browser.location.hash)?.[1];
    // Strip both fragment and query (query tokens are never accepted).
    // If history replacement fails, do not retain or transmit the token.
    try {
      browser.history.replaceState(browser.history.state, '', browser.location.pathname);
    } catch {
      return;
    }
    this.captured = token ?? null;
  }

  takeCapturedToken(): string | null {
    const token = this.captured;
    this.captured = null;
    return token;
  }

  activate(request: InvitationActivationRequest): Observable<{ activated: boolean }> {
    return this.http.post<{ activated: boolean }>(
      environment.apiUrl + '/public/tenant-invitations/activate', request
    );
  }
}
