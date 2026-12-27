import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface SystemUiAccessEntry { key: string; route: string | null; type: string; allowed: boolean; }
export interface SystemUiAccessSnapshot { schemaVersion: number; entries: SystemUiAccessEntry[]; }

@Injectable({ providedIn: 'root' })
export class SystemUiAccessService {
  private readonly http = inject(HttpClient);
  snapshot() {
    return this.http.get<SystemUiAccessSnapshot>(environment.apiUrl + '/system/UiAccess/me');
  }
  decision(key: string) {
    return this.http.get<{ key: string; allowed: boolean }>(
      environment.apiUrl + '/system/UiAccess/me/' + encodeURIComponent(key));
  }
}
