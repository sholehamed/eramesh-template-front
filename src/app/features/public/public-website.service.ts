import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface WebsiteContent { title: string; description: string; }
export type WebsiteState = 'platform' | 'unpublished' | 'not_found' | 'unavailable' | 'published';
export type WebsiteResponse = { state: Exclude<WebsiteState, 'published'> } |
  { state: 'published'; content: WebsiteContent };

export function validWebsiteContent(value: unknown): value is WebsiteContent {
  if (!value || typeof value !== 'object') return false;
  const content = value as WebsiteContent;
  return typeof content.title === 'string' && !!content.title.trim() && content.title.length <= 100 &&
    typeof content.description === 'string' && content.description.length <= 400 &&
    !/\p{Cc}/u.test(content.title + content.description);
}

@Injectable({ providedIn: 'root' })
export class PublicWebsiteService {
  private readonly http = inject(HttpClient);

  read(): Observable<WebsiteResponse> {
    return this.http.get<{ state: unknown; content?: unknown }>(environment.apiUrl + '/public/website').pipe(
      timeout(5000),
      map((response): WebsiteResponse => {
        if (response?.state === 'published' && validWebsiteContent(response.content))
          return { state: 'published', content: response.content };
        return response?.state === 'platform' || response?.state === 'unpublished'
          ? { state: response.state } : { state: 'unavailable' };
      }),
      catchError((error: unknown) => of<WebsiteResponse>({
        state: error instanceof HttpErrorResponse && error.status === 404 &&
          error.error?.state === 'not_found' ? 'not_found' : 'unavailable',
      })),
    );
  }
}
