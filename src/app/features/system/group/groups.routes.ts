import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { unsavedChangesGuard } from '../../../shared/guards/can-deactivate.guard';

export default [
  {
    path: '', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./group-list/group-list.component').then(x => x.GroupListComponent),
    data: { breadcrumb: 'گروه های کاربری', uiKeys: ["system.groups"] }
  },
  {
    path: 'create', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./group-form/group-form.component').then(x => x.GroupFormComponent),
    data: { breadcrumb: 'گروه کاربری جدید', uiKeys: ["system.groups.create"], rootUiKey: 'system.groups', deniedList: '/system/groups' }
  },
  {
    path: ':groupId/edit', canActivate: [systemUiAccessGuard],canDeactivate:[unsavedChangesGuard],
    loadComponent: () =>
      import('./group-form/group-form.component').then(x => x.GroupFormComponent),
    data: { breadcrumb: 'ویرایش گروه کاربری', uiKeys: ["system.groups.edit"], rootUiKey: 'system.groups', deniedList: '/system/groups' }
  },
 {
    path: ':groupId/members', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./group-users/user-group-members.component').then(x => x.UserGroupMembersComponent),
    data: { breadcrumb: 'ویرایش اعضای گروه کاربری', kind: 'members', uiKeys: ["system.groups.members","system.groups.action.manage-members"], rootUiKey: 'system.groups', deniedList: '/system/groups' }
  },
  {
    path: ':groupId/roles', canActivate: [systemUiAccessGuard],
    loadComponent: () =>
      import('./group-users/user-group-members.component').then(x => x.UserGroupMembersComponent),
    data: { breadcrumb: 'مدیریت نقش‌های گروه', kind: 'roles', uiKeys: ["system.groups.roles","system.groups.action.assign-role"], rootUiKey: 'system.groups', deniedList: '/system/groups' }
  },
] as Routes;
