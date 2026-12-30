import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CustomToggleComponent } from './input-toggle.component';
import { CellToggleComponent } from './cell-toggle.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CustomToggleComponent],
  template: `<form [formGroup]="form">
    <app-custom-toggle controlName="active" label="فعال است" (toggleChanged)="changes.push($event)" />
  </form>`,
})
class SwitchHost {
  readonly form = new FormGroup({ active: new FormControl(false, { nonNullable: true }) });
  readonly changes: boolean[] = [];
}

describe('Shared switches', () => {
  it('updates the form once per label click and follows disabled state', () => {
    const fixture = TestBed.createComponent(SwitchHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const caption = root.querySelector<HTMLElement>('.caption')!;
    const input = root.querySelector<HTMLInputElement>('input[role="switch"]')!;
    caption.click();
    expect(host.form.controls.active.value).toBe(true);
    expect(host.changes).toEqual([true]);
    host.form.disable();
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    caption.click();
    expect(host.changes).toEqual([true]);
  });

  it('honors row values and guards disabled changes', () => {
    const fixture = TestBed.createComponent(CellToggleComponent);
    const changes: boolean[] = [];
    fixture.componentInstance.toggleChanged.subscribe(value => changes.push(value));
    fixture.componentRef.setInput('value', true);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    expect(input.checked).toBe(true);
    input.click();
    expect(changes).toEqual([]);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    input.click();
    expect(changes).toEqual([false]);
  });
});
