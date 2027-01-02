import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

import { WEBSITE_SECTIONS, WebsiteContent } from '../../shared/components/website-page/website-content';
export type { WebsiteContent } from '../../shared/components/website-page/website-content';
export type WebsiteState = 'platform' | 'unpublished' | 'not_found' | 'unavailable' | 'published';
export type WebsiteResponse = { state: Exclude<WebsiteState, 'published'> } |
  { state: 'published'; content: WebsiteContent };

export function validWebsiteContent(value: unknown): value is WebsiteContent {
  if (!value || typeof value !== 'object') return false;
  const content = value as WebsiteContent;
  const valid = (text: unknown, limit: number, multiline = false) =>
    typeof text === 'string' && text.length <= limit &&
    !(multiline ? /\p{Cc}/u.test(text.replace(/[\n\r\t]/g, '')) : /\p{Cc}/u.test(text));
  const optional = (text: unknown, limit: number, multiline = false) =>
    text == null || valid(text, limit, multiline);
  const sections = content.sections;
  if (sections != null && (!Array.isArray(sections) || sections.length > WEBSITE_SECTIONS.length ||
    !sections.every(key => WEBSITE_SECTIONS.includes(key)) || new Set(sections).size !== sections.length)) return false;
  return valid(content.title, 100) && !!content.title.trim() && valid(content.description, 400, true) &&
    optional(content.about, 800, true) && optional(content.contactPhone, 40) && optional(content.contactAddress, 300, true);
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
