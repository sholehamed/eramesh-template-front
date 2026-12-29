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
    TestBed.configureTestingModule({ providers: [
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
  });
});
