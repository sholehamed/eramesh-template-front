import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../shared/guards/can-deactivate.guard';
import { systemUiAccessGuard } from '../../shared/guards/system-ui-access.guard';
import { PanelLayoutComponent } from '../../shared/layouts/dashboard-layout/panel-layout.component';
import { SignInComponent } from '../../shared/pages/auth/sign-in/sign-in.component';

export default [
  {
    path: '',
    component: PanelLayoutComponent,
    data: { panelScope: 'system' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'admins',
        loadChildren: () => import('./admin/admins.routes'),
        data: { breadcrumb: 'مدیران سیستم' },
      },
      {
        path: 'users',
        loadChildren: () => import('./user/users.routes'),
        data: { breadcrumb: 'مدیریت کاربران' },
      },
      {
        path: 'roles',
        loadChildren: () => import('./role/roles.routes'),
        data: { breadcrumb: 'مدیریت نقش‌ها' },
      },
      {
        path: 'groups',
        loadChildren: () => import('./group/groups.routes'),
        data: { breadcrumb: 'گروه‌های کاربری' },
      },
      {
        path: 'profile',
        data: { breadcrumb: 'پروفایل من' },
        loadComponent: () => import('./system-profile.component').then(x => x.SystemProfileComponent),
      },
      {
        path: 'dashboard',
        data: { breadcrumb: 'داشبورد سیستم' },
        loadComponent: () =>
          import('./system-dashboard/system-dashboard.component').then(
            (x) => x.SystemDashboardComponent,
          ),
      },
      {
        path: 'tenants',
        loadChildren: () => import('./tenants/tenants.routes'),
        data: { breadcrumb: 'مدیریت مستاجرها' },
      },
      {
        path: 'modules',
        loadChildren: () => import('./modules/modules.routes'),
        data: { breadcrumb: 'مدیریت ماژول ها' },
      },
      {
        path: 'permissions',
        loadChildren: () => import('./resources/permissions/permissions.routes'),
        data: { breadcrumb: 'مدیریت مجوز ها' },
      },
      {
        path: 'api-resources',
        loadChildren: () => import('./resources/api-resources/api-resources.routes'),
        data: { breadcrumb: 'مدیریت منابع سرویس ها' },
      },
      {
        path: 'ui-resources',
        loadChildren: () => import('./resources/ui-resources/ui-resources.routes'),
        data: { breadcrumb: 'مدیریت منابع صفحات ها' },
      },
      {
        path: 'resources',
        loadChildren: () => import('./resources/resources.routes'),
        data: { breadcrumb: 'مدیریت منابع' },
      },
      {
        path: 'plan-catalog',
        canActivate: [systemUiAccessGuard],
        loadComponent: () => import('./plan-catalog/plan-catalog.component').then(x => x.PlanCatalogComponent),
        data: { breadcrumb: 'پلن‌ها و اشتراک‌ها', uiKeys: ['system.plan-catalog'] },
      },
      {
        path: 'plan-catalog/create',
        canActivate: [systemUiAccessGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./plan-catalog/plan-create.component').then(x => x.PlanCreateComponent),
        data: { breadcrumb: 'ایجاد پلن', uiKeys: ['system.plan-catalog', 'system.plan-catalog.create'],
          rootUiKey: 'system.plan-catalog', deniedList: '/system/plan-catalog' },
      },
      {
        path: 'plan-catalog/:versionId/edit',
        canActivate: [systemUiAccessGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./plan-catalog/plan-edit.component').then(x => x.PlanEditComponent),
        data: { breadcrumb: 'ویرایش پیش‌نویس', uiKeys: ['system.plan-catalog', 'system.plan-catalog.edit'],
          rootUiKey: 'system.plan-catalog', deniedList: '/system/plan-catalog' },
      },
      {
        path: 'contact-inbox',
        canActivate: [systemUiAccessGuard],
        loadComponent: () => import('./contact-inbox/contact-inbox.component').then(x => x.ContactInboxComponent),
        data: { breadcrumb: 'پیام‌های تماس', uiKeys: ['system.contact-inbox'] },
      },
      {
        path: 'control-tower',
        canActivate: [systemUiAccessGuard],
        loadComponent: () => import('./control-tower/control-tower.component').then(x => x.ControlTowerComponent),
        data: { breadcrumb: 'مرکز پایش', uiKeys: ['system.control-tower'] },
      },
      {
        path: 'menu-management',
        canActivate: [systemUiAccessGuard],
        loadComponent: () =>
          import('./menu-management/menu-management.component').then((x) => x.MenuManagementPage),
        data: { breadcrumb: 'مدیریت منو', uiKeys: ['system.menu-management'] },
      },
    ],
  },
  {
    path: 'auth',
    children: [{ path: 'login', component: SignInComponent, data: { login_context: 'system' } }],
  },
] as Routes;
