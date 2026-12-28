import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BffBrowserSessionService, TenantBrowserSession } from './bff-browser-session.service';

export interface WorkspaceSummary {
  tenant: { id: string; name: string; slug: string };
  profile: { displayName: string; activityType: string; city: string; address: string;
    requestedPlanKey: string | null; requestedBillingCycle: string | null } | null;
  mainBranch: { id: string; name: string; city: string; address: string } | null;
  branchesCount: number;
  subscriptionStatus: string | null;
}

export interface WorkspaceMenuItem {
  title: string; icon: string | null; route: string | null; externalUrl: string | null;
  childs: WorkspaceMenuItem[];
}
export interface WorkspaceMenuCategory { title: string; items: WorkspaceMenuItem[]; }
export interface WorkspaceUiAccess { key: string; kind: string; route: string; allowed: boolean; }

export interface BranchOption { id: string; name: string; isMain: boolean; }
export interface WorkspaceBranchContext { actorId: string; tenantId: string; items: BranchOption[]; selectedBranchId: string | null; }
const branchGuid = (id: unknown): id is string => typeof id === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) &&
  id !== '00000000-0000-0000-0000-000000000000';

function validatedBranches(value: WorkspaceBranchContext, session: TenantBrowserSession): WorkspaceBranchContext {
  if (!value || !branchGuid(value.actorId) || !branchGuid(value.tenantId) ||
      value.actorId.toLowerCase() !== session.user.id.toLowerCase() ||
      value.tenantId.toLowerCase() !== session.context.tenantId.toLowerCase() ||
      !Array.isArray(value.items) || value.items.length > 1000 ||
      value.items.some(item => !item || !branchGuid(item.id) || typeof item.name !== 'string' || !item.name.trim() ||
        typeof item.isMain !== 'boolean') ||
      new Set(value.items.map(item => item.id.toLowerCase())).size !== value.items.length ||
      (value.selectedBranchId !== null && (!branchGuid(value.selectedBranchId) ||
        !value.items.some(item => item.id.toLowerCase() === value.selectedBranchId!.toLowerCase()))) ||
      (value.items.length === 1 && value.selectedBranchId?.toLowerCase() !== value.items[0].id.toLowerCase()))
    throw new HttpErrorResponse({ status: 502, statusText: 'Invalid branch context' });
  return { ...value, selectedBranchId: value.selectedBranchId?.toLowerCase() ?? null,
    items: value.items.map(item => ({ ...item, id: item.id.toLowerCase() })) };
}

interface WorkspaceState {
  session: TenantBrowserSession;
  summary: WorkspaceSummary;
  navigation: WorkspaceMenuCategory[];
  access: WorkspaceUiAccess[];
  branchContext: WorkspaceBranchContext | null;
}

// Only implemented, reviewed local routes can be rendered. The server
// remains the source of menu membership, labels and effective permissions.
const mountedRoutes = new Set(['/dashboard', '/dashboard/business', '/dashboard/branches', '/dashboard/members', '/dashboard/roles', '/dashboard/groups', '/dashboard/subscription']);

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
  readonly branchContext = computed(() => this.current()?.branchContext ?? null);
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
        branchContext: this.readBranches(session).pipe(catchError(() => of(null))),
      }).pipe(map(result => ({ session, ...result })))),
      tap(({ session, summary, navigation, access, branchContext }) => {
        if (!summary?.tenant || summary.tenant.id?.toLowerCase() !== session.context.tenantId.toLowerCase() ||
            summary.tenant.slug !== session.context.tenantSlug ||
            !Array.isArray(navigation) || !Array.isArray(access?.entries)) {
          throw new HttpErrorResponse({ status: 403, statusText: 'Workspace context mismatch' });
        }
        this.current.set({ session, summary, navigation: projectMountedNavigation(navigation), access: access.entries, branchContext });
      }),
      map(() => undefined),
      catchError(error => {
        this.clear();
        return throwError(() => error);
      }),
    );
  }

  private readBranches(session: TenantBrowserSession): Observable<WorkspaceBranchContext> {
    return this.http.get<WorkspaceBranchContext>(this.base + '/branch-context').pipe(
      map(value => validatedBranches(value, session)),
    );
  }
  refreshBranchContext(): Observable<void> {
    const current = this.current();
    if (!current) return throwError(() => new HttpErrorResponse({ status: 403 }));
    const session = current.session;
    return this.readBranches(session).pipe(
      tap(branchContext => {
        if (this.current()?.session !== session) throw new HttpErrorResponse({ status: 409 });
        this.current.update(state => state ? { ...state, branchContext } : null);
      }),
      map(() => undefined),
      catchError(error => {
        if (this.current()?.session === session) this.current.update(state => state ? { ...state, branchContext: null } : null);
        return throwError(() => error);
      }),
    );
  }
  chooseBranch(id: string): Observable<void> {
    const current = this.current();
    const context = current?.branchContext;
    if (!current || !context || context.items.length < 2 || !branchGuid(id) ||
        !context.items.some(item => item.id === id.toLowerCase()))
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    const session = current.session;
    const stillCurrent = () => this.current()?.session === session && this.current()?.branchContext === context;
    return this.bff.csrf().pipe(
      switchMap(() => stillCurrent() ?
        this.http.put<WorkspaceBranchContext>(this.base + '/branch-context', { branchId: id }) :
        throwError(() => new HttpErrorResponse({ status: 409 }))),
      switchMap(result => {
        if (!stillCurrent() || validatedBranches(result, session).selectedBranchId !== id.toLowerCase())
          return throwError(() => new HttpErrorResponse({ status: 409 }));
        return this.refreshBranchContext().pipe(tap(() => {
          const actual = this.branchContext();
          if (!actual || (actual.items.length > 1 && actual.selectedBranchId !== id.toLowerCase()))
            throw new HttpErrorResponse({ status: 409, statusText: 'Branch preference was not retained' });
        }));
      }),
      catchError(error => {
        if (this.current()?.session === session) this.current.update(state => state ? { ...state, branchContext: null } : null);
        return throwError(() => error);
      }),
    );
  }
  clear(): void { this.current.set(null); }

  logout(): Observable<void> {
    return this.bff.logout().pipe(tap(() => this.clear()));
  }
}
