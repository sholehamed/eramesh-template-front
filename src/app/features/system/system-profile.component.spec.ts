import { SidebarMenuService } from '../../shared/layouts/dashboard-layout/common/sidebar/sidebar-menu.service';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../shared/services/auth.service';
import { SystemProfileComponent } from './system-profile.component';

describe('SystemProfileComponent', () => {
  it('rejects other contexts and supports retry after an error', () => {
    const account = { sub: '1', username: 'operator', account_type: 'system' };
    const responses = [
      of({ ...account, account_type: 'tenant' }),
      throwError(() => new Error('offline')),
      of(account),
    ];
    const roles = [
      throwError(() => new Error('unavailable')),
      of([{ id: '1', title: 'operator' }, { id: '2', title: 'reviewer' }]),
    ];
    TestBed.configureTestingModule({ providers: [
      { provide: SidebarMenuService, useValue: { getRoles: () => roles.shift()! } },
      { provide: AuthService, useValue: { readCurrentUser: () => responses.shift()! } },
    ] });
    const page = TestBed.runInInjectionContext(() => new SystemProfileComponent());
    expect(page.failed()).toBe(true);
    expect(page.user()).toBeNull();
    page.load();
    expect(page.failed()).toBe(true);
    page.load();
    expect(page.failed()).toBe(false);
    expect(page.user()?.username).toBe('operator');
    expect(page.rolesFailed()).toBe(true);
    page.loadRoles();
    expect(page.roles()).toEqual(['operator', 'reviewer']);
    expect(page.rolesFailed()).toBe(false);
    expect(page.pictureId('null')).toBeNull();
    expect(page.pictureId('undefined')).toBeNull();
    expect(page.pictureId('avatar-id')).toBe('avatar-id');
  });
});
