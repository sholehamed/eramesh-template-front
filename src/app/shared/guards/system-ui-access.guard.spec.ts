import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, provideRouter, Router, RouterStateSnapshot } from '@angular/router';
import { firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { systemUiAccessGuard, requiredSystemUiKeys } from './system-ui-access.guard';
import { hasSystemUiAccess, SystemUiAccessEntry, SystemUiAccessService, SystemUiAccessSnapshot } from '../services/system-ui-access.service';

const entry = (key: string, allowed = true, type = key.includes('.action.') ? 'ACTION' : 'PAGE'): SystemUiAccessEntry =>
  ({ key, allowed, type, route: null });
const snapshot = (...entries: SystemUiAccessEntry[]): SystemUiAccessSnapshot => ({ schemaVersion: 2, entries });
const route = (data: Record<string, unknown>, nested = false): ActivatedRouteSnapshot =>
  ({ data, pathFromRoot: [{ paramMap: convertToParamMap(nested ? { resourceId: 'r' } : {}) }] } as unknown as ActivatedRouteSnapshot);

describe('System UI access guard and projection state', () => {
  const request = vi.fn();
  beforeEach(() => {
    request.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SystemUiAccessService, useValue: { snapshot: request } }],
    });
  });
  async function activate(data: Record<string, unknown>, nested = false) {
    const result = TestBed.runInInjectionContext(() => systemUiAccessGuard(route(data, nested), {} as RouterStateSnapshot));
    const decision = isObservable(result) ? await firstValueFrom(result) : await result;
    return typeof decision === 'boolean' ? decision : TestBed.inject(Router).serializeUrl(decision as ReturnType<Router['createUrlTree']>);
  }
  it('requires explicit unique decisions with the correct schema and PAGE/ACTION type', () => {
    const key = 'system.roles.create';
    expect(hasSystemUiAccess(snapshot(entry(key)), key)).toBe(true);
    expect(hasSystemUiAccess(snapshot(entry(key), entry(key, false)), key)).toBe(false);
    expect(hasSystemUiAccess(snapshot(entry(key, true, 'ACTION')), key)).toBe(false);
    expect(hasSystemUiAccess({ ...snapshot(entry(key)), schemaVersion: 1 }, key)).toBe(false);
    expect(hasSystemUiAccess(snapshot())).toBe(false);
  });
  it('requires every key using one fresh request per navigation', async () => {
    const page = 'system.groups.roles', action = 'system.groups.action.assign-role';
    const data = { uiKeys: [page, action], rootUiKey: 'system.groups', deniedList: '/system/groups' };
    request.mockReturnValueOnce(of(snapshot(entry(page), entry(action))));
    expect(await activate(data)).toBe(true);
    request.mockReturnValueOnce(of(snapshot(entry('system.groups'), entry(page), entry(action, false))));
    expect(await activate(data)).toBe('/system/groups?access=forbidden');
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('checks nested resource keys instead of global keys and fails closed on errors', async () => {
    const data = { uiKeys: ['system.permissions.edit'], resourceUiKeys: ['system.resources', 'system.permissions.resource-edit'] };
    expect(requiredSystemUiKeys(route(data, true))).toEqual(data.resourceUiKeys);
    request.mockReturnValueOnce(of(snapshot(entry('system.permissions.edit'))));
    expect(await activate(data, true)).toBe('/system/dashboard?access=forbidden');
    request.mockReturnValueOnce(throwError(() => ({ status: 403 })));
    expect(await activate(data)).toBe('/system/dashboard?access=forbidden');
    expect(await activate({})).toBe('/system/dashboard?access=forbidden');
  });
});
