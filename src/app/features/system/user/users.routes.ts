import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';

// Generic system user mutations are deliberately forbidden by the API.
const unsupportedMutation: CanActivateFn = () => inject(Router).createUrlTree(['/system/users'], { queryParams: { access: 'forbidden' } });
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./user-list/user-list.component').then(x => x.UserListComponent),
    data: { breadcrumb: 'کاربران', uiKeys: ['system.users'] }
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard, unsupportedMutation],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./user-form/user-form.component').then(x => x.UserFormComponent),
    data: { breadcrumb: 'کاربر جدید', uiKeys: ['system.users.create'], rootUiKey: 'system.users', deniedList: '/system/users' }
  },
  {
    path: ':userId/edit', canActivate: [systemUiAccessGuard, unsupportedMutation],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./user-form/user-form.component').then(x => x.UserFormComponent),
    data: { breadcrumb: 'ویرایش کاربر', uiKeys: ['system.users.edit'], rootUiKey: 'system.users', deniedList: '/system/users' }
  },
 
] as Routes;
