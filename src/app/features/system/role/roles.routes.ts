import { inject } from '@angular/core';
import { catchError, forkJoin, map, of } from 'rxjs';
import { SystemUiAccessService } from '../../../shared/services/system-ui-access.service';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

const assignmentAccess: CanActivateFn = () => {
  const router = inject(Router);
  const service = inject(SystemUiAccessService);
  const keys = ['system.roles.permissions', 'system.roles.action.assign-permissions'];
  const denied = router.createUrlTree(['/system/roles'], { queryParams: { access: 'forbidden' } });
  return forkJoin(keys.map(key => service.decision(key))).pipe(
    map(results => results.every((result, i) => result?.key === keys[i] && result.allowed === true) ? true : denied),
    catchError(() => of(denied)));
};

export default [
  {
    path: '',
    loadComponent: () =>
      import('./role-list/role-list.component').then(x => x.RoleListComponent),
    data: { breadcrumb: 'نقش ها' }
  },
  {
    path: 'create',canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./role-form/role-form.component').then(x => x.RoleFormComponent),
    data: { breadcrumb: ' نقش جدید' }
  },
  {
    path: ':userId/edit',canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./role-form/role-form.component').then(x => x.RoleFormComponent),
    data: { breadcrumb: 'ویرایش  نقش' }
  },
  {
    path: ':roleId/permissions', canActivate: [assignmentAccess],
    loadComponent: () =>
      import('./role-permissions-page/role-permissions-page.component').then(x => x.RolePermissionsPageComponent),
    data: { breadcrumb: 'مجوزهای  نقش' }
  },
 
] as Routes;
