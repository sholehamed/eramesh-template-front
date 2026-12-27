import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./tenant-list/tenant-list.component').then(x => x.TenantListComponent),
    data: { breadcrumb: 'مستاجرها', uiKeys: ['system.tenants'] }
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./tenant-form/tenant-form.component').then(x => x.TenantFormComponent),
    data: { breadcrumb: 'مستاجر جدید', uiKeys: ['system.tenants.create'], deniedList: '/system/tenants', rootUiKey: 'system.tenants' }
  },
  {
    path: ':tenantId/edit', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./tenant-form/tenant-form.component').then(x => x.TenantFormComponent),
    data: { breadcrumb: 'ویرایش مستاجر', uiKeys: ['system.tenants.edit'], deniedList: '/system/tenants', rootUiKey: 'system.tenants' }
  },
  {
    path: ':tenantId',
    loadChildren: () => import('./tenant-detail/tenant-detail.routes'),
    data: { breadcrumb: 'جزئیات مستاجر' }
  }
] as Routes;
