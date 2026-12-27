import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SystemUiAccessService } from '../../../shared/services/system-ui-access.service';
import { TokenStorageService } from '../../../shared/services/token-storage.service';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

// Advisory legacy session check; every Admins endpoint independently enforces
// live server authorization. Never infer permissions from the cached session.
const systemSession: CanActivateFn = () => {
  const storage = inject(TokenStorageService);
  return !!storage.getAccessToken() && storage.getAccountType() === 'system'
    ? true : inject(Router).createUrlTree(['/system/auth/login']);
};

const grantPageAccess: CanActivateFn = route => {
  const router = inject(Router);
  const service = inject(SystemUiAccessService);
  const key = route.data['uiKey'];
  const denied = router.createUrlTree(['/system/admins'], { queryParams: { access: 'forbidden' } });
  if (typeof key !== 'string') return denied;
  return service.decision(key).pipe(map(result => result?.key === key && result.allowed === true ? true : denied),
    catchError(() => of(denied)));
};

export default [
  {
    path: '', canActivate: [systemSession],
    loadComponent: () => import('./admin-list/admin-list.component').then(x => x.AdminListComponent),
    data: { breadcrumb: 'مدیران سیستم' },
  },
  {
    path: 'create', canActivate: [systemSession], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-form/admin-form.component').then(x => x.AdminFormComponent),
    data: { breadcrumb: 'ایجاد مدیر' },
  },
  {
    path: 'grant-audit', canActivate: [systemSession, grantPageAccess],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق تغییر دسترسی', uiKey: 'system.admins.grant-audit', kind: 'grant' },
  },
  {
    path: 'lifecycle-audit', canActivate: [systemSession, grantPageAccess],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق چرخه عمر حساب', uiKey: 'system.admins.lifecycle-audit', kind: 'lifecycle' },
  },
  {
    path: 'denial-audit', canActivate: [systemSession, grantPageAccess],
    loadComponent: () => import('./admin-grant-audit/admin-grant-audit.component').then(x => x.AdminGrantAuditComponent),
    data: { breadcrumb: 'سوابق رد دسترسی', uiKey: 'system.admins.denial-audit', kind: 'denial' },
  },
  {
    path: ':userId/edit', canActivate: [systemSession], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-form/admin-form.component').then(x => x.AdminFormComponent),
    data: { breadcrumb: 'مدیریت حساب مدیر' },
  },
  {
    path: ':userId/roles', canActivate: [systemSession, grantPageAccess],
    loadComponent: () => import('./admin-grants/admin-grants.component').then(x => x.AdminGrantsComponent),
    data: { breadcrumb: 'نقش‌های مدیر', kind: 'roles', uiKey: 'system.admins.roles' },
  },
  {
    path: ':userId/permissions', canActivate: [systemSession, grantPageAccess],
    loadComponent: () => import('./admin-grants/admin-grants.component').then(x => x.AdminGrantsComponent),
    data: { breadcrumb: 'مجوزهای مستقیم مدیر', kind: 'permissions', uiKey: 'system.admins.permissions' },
  },
] as Routes;
