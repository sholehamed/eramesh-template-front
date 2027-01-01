import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CustomInputComponent } from './input-string.component';

@Component({
  imports: [ReactiveFormsModule, CustomInputComponent],
  template: `<form [formGroup]="form">
    <app-custom-input controlName="amount" type="number" label="مبلغ" />
    <app-custom-input controlName="code" type="text" label="کد" />
    <app-custom-input controlName="password" type="password" label="رمز عبور" />
  </form>`,
})
class InputHost {
  readonly form = new FormGroup({
    amount: new FormControl<number | null>(null),
    code: new FormControl(''),
    password: new FormControl(''),
  });
}

describe('CustomInputComponent value accessors', () => {
  function setup() {
    const fixture = TestBed.createComponent(InputHost);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const input = (id: string) => host.querySelector<HTMLInputElement>('#' + id)!;
    const enter = (id: string, value: string) => {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    return { fixture, host, input, enter, controls: fixture.componentInstance.form.controls };
  }

  it('writes numbers (including zero and fractions) and null for an empty number field', () => {
    const { controls, enter, input } = setup();
    expect(input('amount').type).toBe('number');
    for (const [typed, expected] of [['1000000', 1000000], ['0', 0], ['1.5', 1.5], ['', null]] as const) {
      enter('amount', typed);
      expect(controls.amount.value).toBe(expected);
    }
    controls.amount.setValue(42);
    expect(input('amount').value).toBe('42');
    controls.amount.disable();
    expect(input('amount').disabled).toBe(true);
  });

  it('preserves string-valued codes and passwords when typing or toggling visibility', () => {
    const { fixture, host, controls, enter, input } = setup();
    enter('code', '00123');
    enter('password', '00123');
    expect(controls.code.value).toBe('00123');
    expect(controls.password.value).toBe('00123');
    host.querySelector<HTMLButtonElement>('button[aria-pressed]')!.click();
    fixture.detectChanges();
    expect(input('password').type).toBe('text');
    expect(input('password').value).toBe('00123');
    expect(controls.password.value).toBe('00123');
  });
});
