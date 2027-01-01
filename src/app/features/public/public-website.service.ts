import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

export type WebsiteState = 'platform' | 'unpublished' | 'not_found' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class PublicWebsiteService {
  private readonly http = inject(HttpClient);

  read(): Observable<WebsiteState> {
    return this.http.get<{ state: unknown }>(environment.apiUrl + '/public/website').pipe(
      timeout(5000),
      map((response): WebsiteState =>
        response?.state === 'platform' || response?.state === 'unpublished'
          ? response.state : 'unavailable'),
      catchError((error: unknown) => of<WebsiteState>(
        error instanceof HttpErrorResponse && error.status === 404 &&
        error.error?.state === 'not_found' ? 'not_found' : 'unavailable')),
    );
  }
}
