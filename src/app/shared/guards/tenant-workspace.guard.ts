import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { TenantWorkspaceService } from '../services/tenant-workspace.service';

export const tenantWorkspaceGuard: CanActivateFn = () => {
  const workspace = inject(TenantWorkspaceService);
  const router = inject(Router);
  return workspace.load().pipe(
    map(() => true as const),
    catchError((error: unknown) => of(router.createUrlTree(['/auth/login'], {
      queryParams: { workspaceStatus: error instanceof HttpErrorResponse && error.status === 401
        ? 'login-required' : error instanceof HttpErrorResponse && error.status === 403
          ? 'forbidden' : 'unavailable' },
    }))),
  );
};
