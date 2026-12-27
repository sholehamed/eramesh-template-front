import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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

// Only explicit, unique and well-typed decisions are accepted. Snapshot state
// is owned by a page instance, never cached across sessions or navigation.
export function hasSystemUiAccess(snapshot: SystemUiAccessSnapshot | null | undefined, ...keys: string[]): boolean {
  if (snapshot?.schemaVersion !== 2 || !Array.isArray(snapshot.entries) || keys.length === 0) return false;
  return keys.every(key => {
    const matches = snapshot.entries.filter(entry => entry?.key === key);
    const expectedType = key.includes('.action.') ? 'ACTION' : 'PAGE';
    return matches.length === 1 && matches[0].allowed === true && matches[0].type === expectedType;
  });
}

export function createSystemUiAccessState() {
  const service = inject(SystemUiAccessService);
  const destroyRef = inject(DestroyRef);
  const snapshot = signal<SystemUiAccessSnapshot | null>(null);
  return {
    load: () => {
      snapshot.set(null);
      service.snapshot().pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => snapshot.set(value),
        error: () => snapshot.set(null),
      });
    },
    allows: (...keys: string[]) => hasSystemUiAccess(snapshot(), ...keys),
  };
}
