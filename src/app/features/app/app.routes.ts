import { Routes } from '@angular/router';
import { tenantWorkspaceGuard } from '../../shared/guards/tenant-workspace.guard';
import { PanelLayoutComponent } from '../../shared/layouts/dashboard-layout/panel-layout.component';

export default [
  {
    path: '',
    component: PanelLayoutComponent,
    data: { panelScope: 'tenant' },
    canActivateChild: [tenantWorkspaceGuard],
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./overview/workspace-overview.component').then(x => x.WorkspaceOverviewComponent),
        data: { breadcrumb: 'داشبورد' } },
      { path: 'business', loadComponent: () => import('./overview/workspace-business.component').then(x => x.WorkspaceBusinessComponent),
        data: { breadcrumb: 'اطلاعات کسب‌وکار' } },
    ],
  },
] as Routes;
