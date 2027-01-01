import { unsavedChangesGuard } from '../../shared/guards/can-deactivate.guard';
import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { tenantWorkspaceGuard } from '../../shared/guards/tenant-workspace.guard';
import { TenantWorkspaceService } from '../../shared/services/tenant-workspace.service';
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
      { path: 'branches/:branchId/members', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.BRANCHES.ASSIGN-MEMBERS', 'ACTION', '/dashboard/branches') &&
          workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members')) || inject(Router).createUrlTree(['/dashboard/branches']);
      }], canDeactivate: [(component: { busy: () => boolean }) => !component.busy()],
        loadComponent: () => import('./branches/branch-members.component').then(x => x.BranchMembersComponent),
        data: { breadcrumb: 'اعضای شعبه' } },
      { path: 'members', loadComponent: () => import('./members/member-list.component').then(x => x.MemberListComponent),
        data: { breadcrumb: 'اعضا' } },
      { path: 'members/create', canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./members/member-form.component').then(x => x.MemberFormComponent),
        data: { breadcrumb: 'ایجاد عضو' } },
      { path: 'members/:memberId/edit', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
          workspace.allows('TENANT.MEMBERS.UPDATE', 'ACTION', '/dashboard/members')) || inject(Router).createUrlTree(['/dashboard/members']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./members/member-profile.component').then(x => x.MemberProfileComponent),
        data: { breadcrumb: 'ویرایش مشخصات عضو' } },
      { path: 'members/audit', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') ||
        inject(Router).createUrlTree(['/dashboard'])],
        loadComponent: () => import('./audit/workspace-audit.component').then(x => x.WorkspaceAuditComponent),
        data: { breadcrumb: 'سوابق امنیتی اعضا', auditKind: 'members' } },
      { path: 'members/:memberId/audit', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') ||
        inject(Router).createUrlTree(['/dashboard'])],
        loadComponent: () => import('./audit/workspace-audit.component').then(x => x.WorkspaceAuditComponent),
        data: { breadcrumb: 'سوابق امنیتی عضو', auditKind: 'members' } },
      { path: 'members/:memberId/effective-permissions', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
          workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') &&
          workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups')) || inject(Router).createUrlTree(['/dashboard/members']);
      }], loadComponent: () => import('./members/member-effective-permissions.component').then(x => x.MemberEffectivePermissionsComponent),
        data: { breadcrumb: 'دسترسی مؤثر عضو' } },
      { path: 'members/:memberId/roles', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
          workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles')) || inject(Router).createUrlTree(['/dashboard']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./members/member-roles.component').then(x => x.MemberRolesComponent),
        data: { breadcrumb: 'نقش‌های عضو' } },
      { path: 'roles', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') || inject(Router).createUrlTree(['/dashboard'])],
        loadComponent: () => import('./roles/role-list.component').then(x => x.RoleListComponent),
        data: { breadcrumb: 'نقش‌ها' } },
      { path: 'roles/create', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') &&
          workspace.allows('TENANT.ROLES.CREATE', 'ACTION', '/dashboard/roles')) || inject(Router).createUrlTree(['/dashboard/roles']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./roles/role-form.component').then(x => x.RoleFormComponent),
        data: { breadcrumb: 'ایجاد نقش' } },
      { path: 'roles/:roleId/edit', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') &&
          (workspace.allows('TENANT.ROLES.UPDATE', 'ACTION', '/dashboard/roles') ||
           workspace.allows('TENANT.ROLES.CHANGE-STATE', 'ACTION', '/dashboard/roles'))) || inject(Router).createUrlTree(['/dashboard/roles']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./roles/role-form.component').then(x => x.RoleFormComponent),
        data: { breadcrumb: 'مدیریت نقش' } },
      { path: 'groups', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') || inject(Router).createUrlTree(['/dashboard'])],
        loadComponent: () => import('./groups/group-list.component').then(x => x.GroupListComponent),
        data: { breadcrumb: 'گروه‌ها' } },
      { path: 'groups/create', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
          workspace.allows('TENANT.GROUPS.CREATE', 'ACTION', '/dashboard/groups')) || inject(Router).createUrlTree(['/dashboard/groups']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./groups/group-form.component').then(x => x.GroupFormComponent),
        data: { breadcrumb: 'ایجاد گروه' } },
      { path: 'groups/:groupId/audit', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
          workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
          workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles')) || inject(Router).createUrlTree(['/dashboard/groups']);
      }], loadComponent: () => import('./audit/workspace-audit.component').then(x => x.WorkspaceAuditComponent),
        data: { breadcrumb: 'سوابق امنیتی گروه', auditKind: 'groups' } },
      { path: 'groups/:groupId/members', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
          workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members')) || inject(Router).createUrlTree(['/dashboard/groups']);
      }], canDeactivate: [(component: { busy: () => boolean }) => !component.busy()],
        loadComponent: () => import('./groups/group-assignments.component').then(x => x.GroupAssignmentsComponent),
        data: { breadcrumb: 'اعضای گروه', assignment: 'members' } },
      { path: 'groups/:groupId/roles', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
          workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles')) || inject(Router).createUrlTree(['/dashboard/groups']);
      }], canDeactivate: [(component: { busy: () => boolean }) => !component.busy()],
        loadComponent: () => import('./groups/group-assignments.component').then(x => x.GroupAssignmentsComponent),
        data: { breadcrumb: 'نقش‌های گروه', assignment: 'roles' } },
      { path: 'groups/:groupId/edit', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups') &&
          (workspace.allows('TENANT.GROUPS.UPDATE', 'ACTION', '/dashboard/groups') ||
           workspace.allows('TENANT.GROUPS.CHANGE-STATE', 'ACTION', '/dashboard/groups'))) || inject(Router).createUrlTree(['/dashboard/groups']);
      }], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./groups/group-form.component').then(x => x.GroupFormComponent),
        data: { breadcrumb: 'مدیریت گروه' } },
      { path: 'roles/:roleId/audit', canActivate: [() => {
        const workspace = inject(TenantWorkspaceService);
        return (workspace.allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') &&
          workspace.allows('TENANT.MEMBERS.READ', 'PAGE', '/dashboard/members') &&
          workspace.allows('TENANT.GROUPS.READ', 'PAGE', '/dashboard/groups')) || inject(Router).createUrlTree(['/dashboard/roles']);
      }], loadComponent: () => import('./audit/workspace-audit.component').then(x => x.WorkspaceAuditComponent),
        data: { breadcrumb: 'سوابق امنیتی نقش', auditKind: 'roles' } },
      { path: 'roles/:roleId/permissions', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.ROLES.READ', 'PAGE', '/dashboard/roles') || inject(Router).createUrlTree(['/dashboard'])],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./roles/role-permissions.component').then(x => x.RolePermissionsComponent),
        data: { breadcrumb: 'دسترسی‌های نقش' } },
      { path: 'profile', canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./profile/personal-profile.component').then(x => x.PersonalProfileComponent),
        data: { breadcrumb: 'پروفایل من' } },
      { path: 'profile/security', canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./profile/personal-security.component').then(x => x.PersonalSecurityComponent),
        data: { breadcrumb: 'امنیت حساب' } },
      { path: 'subscription', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.SUBSCRIPTION.READ', 'PAGE', '/dashboard/subscription') ||
        inject(Router).createUrlTree(['/dashboard'])], canDeactivate: [(component: { busy: () => boolean }) => !component.busy()],
        loadComponent: () => import('./subscription/workspace-subscription.component').then(x => x.WorkspaceSubscriptionComponent),
        data: { breadcrumb: 'اشتراک و سفارش‌ها' } },
      { path: 'business/website', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.WEBSITE.MANAGE', 'ACTION', '/dashboard/business') ||
        inject(Router).createUrlTree(['/dashboard/business'])], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./overview/workspace-website.component').then(x => x.WorkspaceWebsiteComponent),
        data: { breadcrumb: 'مدیریت وب‌سایت' } },
      { path: 'business/edit', canActivate: [() => inject(TenantWorkspaceService).allows('TENANT.BUSINESS.UPDATE', 'ACTION', '/dashboard/business') ||
        inject(Router).createUrlTree(['/dashboard/business'])], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./overview/workspace-business-form.component').then(x => x.WorkspaceBusinessFormComponent),
        data: { breadcrumb: 'ویرایش اطلاعات کسب‌وکار' } },
      { path: 'business', loadComponent: () => import('./overview/workspace-business.component').then(x => x.WorkspaceBusinessComponent),
        data: { breadcrumb: 'اطلاعات کسب‌وکار' } },
    ],
  },
] as Routes;
