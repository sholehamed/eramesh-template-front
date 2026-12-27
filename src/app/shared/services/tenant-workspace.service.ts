import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, forkJoin, map, Observable, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BffBrowserSessionService, TenantBrowserSession } from './bff-browser-session.service';

export interface WorkspaceSummary {
  tenant: { id: string; name: string; slug: string };
  profile: { displayName: string; activityType: string; city: string; address: string;
    requestedPlanKey: string | null; requestedBillingCycle: string | null } | null;
  mainBranch: { id: string; name: string; city: string; address: string } | null;
  branchesCount: number;
  subscriptionStatus: string;
}

export interface WorkspaceMenuItem {
  title: string; icon: string | null; route: string | null; externalUrl: string | null;
  childs: WorkspaceMenuItem[];
}
export interface WorkspaceMenuCategory { title: string; items: WorkspaceMenuItem[]; }
export interface WorkspaceUiAccess { key: string; kind: string; route: string; allowed: boolean; }

interface WorkspaceState {
  session: TenantBrowserSession;
  summary: WorkspaceSummary;
  navigation: WorkspaceMenuCategory[];
  access: WorkspaceUiAccess[];
}

// Only implemented, reviewed local routes can be rendered. The server
// remains the source of menu membership, labels and effective permissions.
const mountedRoutes = new Set(['/dashboard', '/dashboard/business', '/dashboard/branches', '/dashboard/members', '/dashboard/roles', '/dashboard/groups']);

export function projectMountedNavigation(categories: WorkspaceMenuCategory[]): WorkspaceMenuCategory[] {
  return categories.map(category => {
    const items: WorkspaceMenuItem[] = [];
    function visit(source: WorkspaceMenuItem[]): void {
      for (const item of source) {
        if (item.route && !mountedRoutes.has(item.route)) continue;
        if (item.route && !item.externalUrl && mountedRoutes.has(item.route)) {
          items.push({ ...item, externalUrl: null, childs: [] });
        }
        if (Array.isArray(item.childs)) visit(item.childs);
      }
    }
    visit(category.items);
    return { title: category.title, items };
  }).filter(category => category.items.length > 0);
}

@Injectable({ providedIn: 'root' })
export class TenantWorkspaceService {
  private readonly http = inject(HttpClient);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly base = environment.apiUrl + '/tenant/workspace';
  private readonly current = signal<WorkspaceState | null>(null);
  readonly session = computed(() => this.current()?.session ?? null);
  readonly summary = computed(() => this.current()?.summary ?? null);
  readonly navigation = computed(() => this.current()?.navigation ?? []);

  allows(key: string, kind?: string, route?: string): boolean {
    const matches = this.current()?.access.filter(item => item?.key === key) ?? [];
    return matches.length === 1 && matches[0].allowed === true &&
      (kind === undefined || matches[0].kind === kind) && (route === undefined || matches[0].route === route);
  }

  load(): Observable<void> {
    this.clear();
    return this.bff.readTenantSession().pipe(
      switchMap(session => forkJoin({
        summary: this.http.get<WorkspaceSummary>(this.base),
        navigation: this.http.get<WorkspaceMenuCategory[]>(this.base + '/navigation/me'),
        access: this.http.get<{ entries: WorkspaceUiAccess[] }>(this.base + '/ui-access/me'),
      }).pipe(map(result => ({ session, ...result })))),
      tap(({ session, summary, navigation, access }) => {
        if (!summary?.tenant || summary.tenant.id?.toLowerCase() !== session.context.tenantId.toLowerCase() ||
            summary.tenant.slug !== session.context.tenantSlug ||
            !Array.isArray(navigation) || !Array.isArray(access?.entries)) {
          throw new HttpErrorResponse({ status: 403, statusText: 'Workspace context mismatch' });
        }
        this.current.set({ session, summary, navigation: projectMountedNavigation(navigation), access: access.entries });
      }),
      map(() => undefined),
      catchError(error => {
        this.clear();
        return throwError(() => error);
      }),
    );
  }

  clear(): void { this.current.set(null); }

  logout(): Observable<void> {
    return this.bff.logout().pipe(tap(() => this.clear()));
  }
}
