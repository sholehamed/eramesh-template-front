import { unsavedChangesGuard } from '../../shared/guards/can-deactivate.guard';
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
      { path: 'branches', loadComponent: () => import('./branches/branch-list.component').then(x => x.BranchListComponent),
        data: { breadcrumb: 'شعب' } },
      { path: 'branches/create', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./branches/branch-form.component').then(x => x.BranchFormComponent),
        data: { breadcrumb: 'ایجاد شعبه' } },
      { path: 'branches/:branchId/edit', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./branches/branch-form.component').then(x => x.BranchFormComponent),
        data: { breadcrumb: 'ویرایش شعبه' } },
      { path: 'members', loadComponent: () => import('./members/member-list.component').then(x => x.MemberListComponent),
        data: { breadcrumb: 'اعضا' } },
      { path: 'members/create', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./members/member-form.component').then(x => x.MemberFormComponent),
        data: { breadcrumb: 'ایجاد عضو' } },
      { path: 'business', loadComponent: () => import('./overview/workspace-business.component').then(x => x.WorkspaceBusinessComponent),
        data: { breadcrumb: 'اطلاعات کسب‌وکار' } },
    ],
  },
] as Routes;
