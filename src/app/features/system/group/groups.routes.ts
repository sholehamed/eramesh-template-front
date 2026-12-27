import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { SystemUiAccessService } from '../../../shared/services/system-ui-access.service';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

const assignmentAccess: CanActivateFn = route => {
  const router = inject(Router);
  const service = inject(SystemUiAccessService);
  const keys = route.data['kind'] === 'roles' ?
    ['system.groups.roles', 'system.groups.action.assign-role'] :
    ['system.groups.members', 'system.groups.action.manage-members'];
  const denied = router.createUrlTree(['/system/groups'], { queryParams: { access: 'forbidden' } });
  return forkJoin(keys.map(key => service.decision(key))).pipe(
    map(results => results.every((result, i) => result?.key === keys[i] && result.allowed === true) ? true : denied),
    catchError(() => of(denied)));
};

export default [
  {
    path: '',
    loadComponent: () =>
      import('./group-list/group-list.component').then(x => x.GroupListComponent),
    data: { breadcrumb: 'گروه های کاربری' }
  },
  {
    path: 'create',canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./group-form/group-form.component').then(x => x.GroupFormComponent),
    data: { breadcrumb: 'گروه کاربری جدید' }
  },
  {
    path: ':groupId/edit',canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./group-form/group-form.component').then(x => x.GroupFormComponent),
    data: { breadcrumb: 'ویرایش گروه کاربری' }
  },
 {
    path: ':groupId/members', canActivate: [assignmentAccess],
    loadComponent: () =>
      import('./group-users/user-group-members.component').then(x => x.UserGroupMembersComponent),
    data: { breadcrumb: 'ویرایش اعضای گروه کاربری', kind: 'members' }
  },
  {
    path: ':groupId/roles', canActivate: [assignmentAccess],
    loadComponent: () =>
      import('./group-users/user-group-members.component').then(x => x.UserGroupMembersComponent),
    data: { breadcrumb: 'مدیریت نقش‌های گروه', kind: 'roles' }
  },
] as Routes;
