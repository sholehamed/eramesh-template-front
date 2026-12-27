import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../../shared/guards/system-ui-access.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./permission-list/permission-list.component').then(x => x.PermissionListComponent),
    data: { breadcrumb: 'مدیریت مجوزها', uiKeys: ['system.permissions'],
      resourceUiKeys: ['system.resources', 'system.permissions.resource-list'] },
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./permission-form/permission-form.component').then(x => x.PermissionFormComponent),
    data: { breadcrumb: 'مجوز جدید', uiKeys: ['system.permissions.create'],
      resourceUiKeys: ['system.resources', 'system.permissions.resource-list', 'system.permissions.resource-create'],
      rootUiKey: 'system.permissions', deniedList: '/system/permissions' },
  },
  {
    path: ':permissionId/edit', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./permission-form/permission-form.component').then(x => x.PermissionFormComponent),
    data: { breadcrumb: 'ویرایش مجوز', uiKeys: ['system.permissions.edit'],
      resourceUiKeys: ['system.resources', 'system.permissions.resource-list', 'system.permissions.resource-edit'],
      rootUiKey: 'system.permissions', deniedList: '/system/permissions' },
  },
  { path: '**', redirectTo: '/notfound' },
] as Routes;
