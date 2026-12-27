import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { TokenStorageService } from '../../../shared/services/token-storage.service';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

// Advisory legacy session check; every Admins endpoint independently enforces
// live server authorization. Never infer permissions from the cached session.
const systemSession: CanActivateFn = () => {
  const storage = inject(TokenStorageService);
  return !!storage.getAccessToken() && storage.getAccountType() === 'system'
    ? true : inject(Router).createUrlTree(['/system/auth/login']);
};


export default [
  {
    path: '', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-list/admin-list.component').then(x => x.AdminListComponent),
    data: { breadcrumb: 'مدیران سیستم', uiKeys: ['system.admins'] },
  },
  {
    path: 'create', canActivate: [systemSession, systemUiAccessGuard], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-form/admin-form.component').then(x => x.AdminFormComponent),
    data: { breadcrumb: 'ایجاد مدیر', uiKeys: ['system.admins.create'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: 'grant-audit', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق تغییر دسترسی', kind: 'grant', uiKeys: ['system.admins.grant-audit'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: 'lifecycle-audit', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق چرخه عمر حساب', kind: 'lifecycle', uiKeys: ['system.admins.lifecycle-audit'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: 'denial-audit', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق رد دسترسی', kind: 'denial', uiKeys: ['system.admins.denial-audit'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: ':userId/edit', canActivate: [systemSession, systemUiAccessGuard], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-form/admin-form.component').then(x => x.AdminFormComponent),
    data: { breadcrumb: 'مدیریت حساب مدیر', uiKeys: ['system.admins.edit'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: ':userId/roles', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-grants/admin-grants.component').then(x => x.AdminGrantsComponent),
    data: { breadcrumb: 'نقش‌های مدیر', kind: 'roles', uiKeys: ['system.admins.roles', 'system.admins.action.assign-role'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
  {
    path: ':userId/permissions', canActivate: [systemSession, systemUiAccessGuard],
    loadComponent: () => import('./admin-grants/admin-grants.component').then(x => x.AdminGrantsComponent),
    data: { breadcrumb: 'مجوزهای مستقیم مدیر', kind: 'permissions', uiKeys: ['system.admins.permissions', 'system.admins.action.assign-permission'], deniedList: '/system/admins', rootUiKey: 'system.admins' },
  },
] as Routes;
