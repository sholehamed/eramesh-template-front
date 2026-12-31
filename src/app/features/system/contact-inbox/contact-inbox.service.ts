import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';

export interface Cursor { receivedUtc: string; id: string }
export interface Summary extends Cursor { senderName: string }
export interface Page { items: Summary[]; next: Cursor | null }
export interface Details extends Summary { email: string | null; phone: string | null; message: string }

@Injectable({ providedIn: 'root' })
export class ContactInboxService {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl + '/system/ContactInbox/messages';

  list(cursor: Cursor | null) {
    let params = new HttpParams();
    if (cursor) params = params.set('beforeUtc', cursor.receivedUtc).set('beforeId', cursor.id);
    return this.http.get<Page>(this.url, { params });
  }

  detail(id: string) {
    return this.http.get<Details>(this.url + '/' + encodeURIComponent(id));
  }
}
