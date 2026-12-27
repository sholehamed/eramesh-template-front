import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { AuthService, FirstLoginCompletion, InteractiveLoginResponse } from '../../../services/auth.service';
import { SystemFirstLoginComponent } from './system-first-login.component';

describe('restricted System first login', () => {
  const challenge = 'A'.repeat(64);
  const temporaryPassword = 'ABCDEF-GHJKLM-NPQRST-UVWXYZ';
  const newPassword = 'New-Fixture-Password-123';
  let response: InteractiveLoginResponse;
  let completion: Subject<FirstLoginCompletion>;
  let resolves: { userName: string; temporaryPassword: string }[];
  let writes: { challenge: string; newPassword: string }[];
  let fixture: ComponentFixture<SystemFirstLoginComponent>;

  beforeEach(async () => {
    response = { status: 'password_change_required', challenge, expiresAtUtc: new Date(Date.now() + 60_000).toISOString() };
    completion = new Subject<FirstLoginCompletion>();
    resolves = [];
    writes = [];
    await TestBed.configureTestingModule({
      imports: [SystemFirstLoginComponent],
      providers: [{ provide: AuthService, useValue: {
        resolveSystemFirstLogin: (input: typeof resolves[number]) => { resolves.push(input); return of(response); },
        completeSystemFirstLogin: (input: typeof writes[number]) => { writes.push(input); return completion; },
      } }],
    }).compileComponents();
    fixture = TestBed.createComponent(SystemFirstLoginComponent);
  });

  function enter(): SystemFirstLoginComponent {
    const component = fixture.componentInstance;
    component.resolveForm.setValue({ userName: 'fixture', temporaryPassword });
    component.resolve();
    return component;
  }

  it('uses shared inputs, clears secrets, completes once and returns to ordinary login', () => {
    const component = enter();
    expect(resolves).toEqual([{ userName: 'fixture', temporaryPassword }]);
    expect(component.resolveForm.controls.temporaryPassword.value).toBe('');
    expect(component.state()).toBe('change');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-custom-input').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('input[autocomplete="new-password"]').length).toBe(2);
    component.changeForm.setValue({ newPassword, confirmPassword: 'different' });
    component.complete();
    expect(writes.length).toBe(0);
    component.changeForm.setValue({ newPassword, confirmPassword: newPassword });
    component.complete();
    component.complete();
    expect(writes).toEqual([{ challenge, newPassword }]);
    expect(component.changeForm.controls.newPassword.value).toBe('');
    completion.next({ passwordChanged: true, requiresRelogin: true });
    expect(component.state()).toBe('changed');
    let closed = false;
    component.closed.subscribe(() => { closed = true; });
    component.close();
    expect(closed).toBe(true);
    expect(resolves.length).toBe(1);
  });

  it('fails closed for normal login decisions, malformed and expired challenges', () => {
    for (const invalid of [{ status: 'continue_login' }, { ...response, challenge: 'bad' },
      { ...response, expiresAtUtc: new Date(Date.now() - 1).toISOString() }]) {
      response = invalid;
      expect(enter().state()).toBe('resolve');
    }
    expect(writes.length).toBe(0);
  });

  it('discards the proof after uncertain completion', () => {
    const component = enter();
    component.changeForm.setValue({ newPassword, confirmPassword: newPassword });
    component.complete();
    completion.error(new Error('fixture'));
    expect(component.state()).toBe('resolve');
    expect(component.error()).not.toContain(challenge);
    component.complete();
    expect(writes.length).toBe(1);
  });
});
