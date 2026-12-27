import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./role-list/role-list.component').then(x => x.RoleListComponent),
    data: { breadcrumb: 'نقش ها', uiKeys: ["system.roles"] }
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./role-form/role-form.component').then(x => x.RoleFormComponent),
    data: { breadcrumb: ' نقش جدید', uiKeys: ["system.roles.create"], rootUiKey: 'system.roles', deniedList: '/system/roles' }
  },
  {
    path: ':userId/edit', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./role-form/role-form.component').then(x => x.RoleFormComponent),
    data: { breadcrumb: 'ویرایش  نقش', uiKeys: ["system.roles.edit"], rootUiKey: 'system.roles', deniedList: '/system/roles' }
  },
  {
    path: ':roleId/permissions', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./role-permissions-page/role-permissions-page.component').then(x => x.RolePermissionsPageComponent),
    data: { breadcrumb: 'مجوزهای  نقش', uiKeys: ["system.roles.permissions","system.roles.action.assign-permissions"], rootUiKey: 'system.roles', deniedList: '/system/roles' }
  },
 
] as Routes;
