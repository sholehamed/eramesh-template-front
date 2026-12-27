import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../../shared/guards/system-ui-access.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./api-resource-list/api-resource-list.component').then(x => x.ApiResourceListComponent),
    data: { breadcrumb: 'منابع سرویس', uiKeys: ['system.api-resources'],
      resourceUiKeys: ['system.resources', 'system.api-resources.resource-list'] },
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./api-resource-form/api-resource-form.component').then(x => x.ApiResourceFormComponent),
    data: { breadcrumb: 'سرویس جدید', uiKeys: ['system.api-resources.create'],
      resourceUiKeys: ['system.resources', 'system.api-resources.resource-list', 'system.api-resources.resource-create'],
      rootUiKey: 'system.api-resources', deniedList: '/system/api-resources' },
  },
  {
    path: ':apiResourceId/edit', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./api-resource-form/api-resource-form.component').then(x => x.ApiResourceFormComponent),
    data: { breadcrumb: 'ویرایش سرویس', uiKeys: ['system.api-resources.edit'],
      resourceUiKeys: ['system.resources', 'system.api-resources.resource-list', 'system.api-resources.resource-edit'],
      rootUiKey: 'system.api-resources', deniedList: '/system/api-resources' },
  },
  { path: '**', redirectTo: '/notfound' },
] as Routes;
