import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../../shared/guards/system-ui-access.guard';

export default [
  {
    path: '',
    loadComponent: () =>
      import('./tenant-detail.component').then(x => x.TenantDetailComponent),
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },

      {
        path: 'overview', canActivate: [systemUiAccessGuard],
        loadComponent: () =>
          import('./tenant-overview/tenant-overview.component').then(x => x.TenantOverviewComponent),
        data: { breadcrumb: 'نمای کلی', uiKeys: ['system.tenants.overview'], deniedList: '/system/tenants', rootUiKey: 'system.tenants' }
      },
      { path: 'users', redirectTo: 'overview' },
      { path: 'roles', redirectTo: 'overview' },
      { path: 'groups', redirectTo: 'overview' },
      { path: 'permissions', redirectTo: 'overview' },
      { path: 'settings', redirectTo: 'overview' }
    ]
  }
] as Routes;
