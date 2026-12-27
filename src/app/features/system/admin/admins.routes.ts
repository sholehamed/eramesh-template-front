import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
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
    path: ':userId/edit', canActivate: [systemSession], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-form/admin-form.component').then(x => x.AdminFormComponent),
    data: { breadcrumb: 'مدیریت حساب مدیر' },
  },
] as Routes;
