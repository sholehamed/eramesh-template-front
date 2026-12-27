import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../../shared/guards/system-ui-access.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./ui-resource-list/ui-resource-list.component').then(x => x.UiResourceListComponent),
    data: { breadcrumb: 'منابع صفحه', uiKeys: ['system.ui-resources'],
      resourceUiKeys: ['system.resources', 'system.ui-resources.resource-list'] },
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./ui-resource-form/ui-resource-form.component').then(x => x.UiResourceFormComponent),
    data: { breadcrumb: 'صفحه جدید', uiKeys: ['system.ui-resources.create'],
      resourceUiKeys: ['system.resources', 'system.ui-resources.resource-list', 'system.ui-resources.resource-create'],
      rootUiKey: 'system.ui-resources', deniedList: '/system/ui-resources' },
  },
  {
    path: ':uiResourceId/edit', canActivate: [systemUiAccessGuard],
    loadComponent: () => import('./ui-resource-form/ui-resource-form.component').then(x => x.UiResourceFormComponent),
    data: { breadcrumb: 'ویرایش صفحه', uiKeys: ['system.ui-resources.edit'],
      resourceUiKeys: ['system.resources', 'system.ui-resources.resource-list', 'system.ui-resources.resource-edit'],
      rootUiKey: 'system.ui-resources', deniedList: '/system/ui-resources' },
  },
  { path: '**', redirectTo: '/notfound' },
] as Routes;
