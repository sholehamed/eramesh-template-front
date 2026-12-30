import { FeedbackService } from '../services/feedback.service';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { Subject, of, throwError } from 'rxjs';
import { LoadingButtonComponent } from './loading-button.component';
import { FormRequest } from './form-request';

describe('Shared loading behavior', () => {
  let messages: string[];
  beforeEach(() => {
    messages = [];
    TestBed.configureTestingModule({
      providers: [{ provide: FeedbackService, useValue: { show: (kind: string) => messages.push(kind) } }],
    });
  });

  it('preserves submit semantics and independent disabled state', () => {
    const fixture = TestBed.createComponent(LoadingButtonComponent);
    fixture.componentRef.setInput('label', 'ذخیره');
    fixture.componentRef.setInput('type', 'submit');
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.type).toBe('submit');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fixture.componentRef.setInput('disabled', true);
    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('ذخیره');
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
  });

  it('only emits an enabled standalone action, never a submit', () => {
    const fixture = TestBed.createComponent(LoadingButtonComponent);
    fixture.componentRef.setInput('label', 'قفل حساب');
    fixture.componentRef.setInput('variant', 'outlined');
    fixture.componentRef.setInput('loading', false);
    let actions = 0;
    fixture.componentInstance.action.subscribe(() => actions++);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.type).toBe('button');
    button.click();
    expect(actions).toBe(1);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    button.click();
    expect(actions).toBe(1);
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('type', 'submit');
    fixture.detectChanges();
    button.click();
    expect(actions).toBe(1);
  });

  it('isolates text button progress between rows and restores the original action', () => {
    const rows = ['اول', 'دوم'].map(label => {
      const fixture = TestBed.createComponent(LoadingButtonComponent);
      fixture.componentRef.setInput('label', label);
      fixture.componentRef.setInput('variant', 'text');
      fixture.componentRef.setInput('loading', false);
      fixture.detectChanges();
      return fixture;
    });
    const first = rows[0]!;
    const second = rows[1]!;
    first.componentRef.setInput('loading', true);
    first.detectChanges();
    expect(first.nativeElement.querySelector('button').disabled).toBe(true);
    expect(first.nativeElement.querySelector('[role="status"]')).toBeTruthy();
    expect(second.nativeElement.querySelector('button').disabled).toBe(false);
    expect(second.nativeElement.querySelector('[role="status"]')).toBeNull();
    first.componentRef.setInput('loading', false);
    first.detectChanges();
    expect(first.nativeElement.textContent).toContain('اول');
    expect(first.nativeElement.querySelector('button').disabled).toBe(false);
  });

  it('blocks duplicate saves and permits retry after failure', () => {
    const state = TestBed.runInInjectionContext(() => new FormRequest());
    const form = new FormGroup({});
    const pending = new Subject<void>();
    let starts = 0;
    let completions = 0;
    const start = () => { starts++; return pending; };
    const done = () => { completions++; };
    state.save(form, start, done);
    state.save(form, start, done);
    expect(starts).toBe(1);
    expect(state.saving()).toBe(true);
    pending.error(new Error('offline'));
    expect(state.saveFailed()).toBe(true);
    expect(messages).toEqual([]);
    expect(state.saving()).toBe(false);
    state.save(form, () => of(true), done);
    expect(completions).toBe(1);
    expect(messages).toEqual(['success']);
    expect(state.saveFailed()).toBe(false);
  });

  it('prevents saving an unloaded record until a successful retry', () => {
    const state = TestBed.runInInjectionContext(() => new FormRequest());
    state.load(() => throwError(() => new Error('offline')), () => {});
    expect(state.loadFailed()).toBe(true);
    let writes = 0;
    state.save(new FormGroup({}), () => { writes++; return of(true); }, () => {});
    expect(writes).toBe(0);
    state.load(() => of(true), () => {});
    expect(state.loadFailed()).toBe(false);
    expect(state.loading()).toBe(false);
  });
});
