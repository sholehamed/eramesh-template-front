import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { hasSystemUiAccess, SystemUiAccessService } from '../services/system-ui-access.service';

export function requiredSystemUiKeys(route: ActivatedRouteSnapshot): string[] {
  const nested = route.pathFromRoot.some(node => node.paramMap.has('resourceId'));
  const keys: unknown = nested && route.data['resourceUiKeys'] !== undefined ?
    route.data['resourceUiKeys'] : route.data['uiKeys'];
  return Array.isArray(keys) && keys.every(key => typeof key === 'string' && key.length > 0) ? keys : [];
}

// One live snapshot per activation, including direct URL navigation.
// The API remains authoritative; this guard is only a UI affordance.
export const systemUiAccessGuard: CanActivateFn = route => {
  const router = inject(Router);
  const service = inject(SystemUiAccessService);
  const keys = requiredSystemUiKeys(route);
  const denied = router.createUrlTree(['/system/dashboard'], { queryParams: { access: 'forbidden' } });
  if (!keys.length) return denied;
  return service.snapshot().pipe(
    map(snapshot => {
      if (hasSystemUiAccess(snapshot, ...keys)) return true;
      const fallback: unknown = route.data['deniedList'];
      const rootKey: unknown = route.data['rootUiKey'];
      if (typeof fallback === 'string' && typeof rootKey === 'string' &&
          hasSystemUiAccess(snapshot, rootKey)) {
        return router.createUrlTree([fallback], { queryParams: { access: 'forbidden' } });
      }
      return denied;
    }),
    catchError(() => of(denied)),
  );
};
