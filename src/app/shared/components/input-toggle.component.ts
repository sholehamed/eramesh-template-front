import { Component, Input, Output, EventEmitter } from '@angular/core';
import {
  AbstractControl,
  ControlContainer,
  FormGroupDirective,
  ReactiveFormsModule
} from '@angular/forms';
import { ValidationError } from './input-string.component';

@Component({
  selector: 'app-custom-toggle',
  standalone: true,
  imports: [ReactiveFormsModule],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  template: `
    <div class="switch-field">
      <label class="ui-switch" [class.warn]="color === 'warn'" [class.label-first]="labelPosition === 'before'">
        <input #toggle type="checkbox" role="switch" [attr.id]="id || null"
               [formControlName]="controlName" [attr.aria-label]="label || controlName"
               (change)="onToggleChange(toggle.checked)" />
        <span class="track" aria-hidden="true"></span>
        <span class="caption">{{ label }}</span>
      </label>
      @if (getErrorMessage(); as message) {
        <div class="switch-error" role="alert">{{ message }}</div>
      }
    </div>
  `,
  styleUrl: './switch.component.css',
})
export class CustomToggleComponent {
  @Input({ required: true }) controlName!: string;
  @Input() label: string = '';
  @Input() id: string = '';
  @Input() color: 'primary' | 'accent' | 'warn' = 'primary';
  @Input() labelPosition: 'before' | 'after' = 'after';
  @Input() validationErrors: ValidationError[] = [];

  @Output() toggleChanged = new EventEmitter<boolean>();

  constructor(private controlContainer: ControlContainer) {}

  get control(): AbstractControl | null {
    return this.controlContainer.control?.get(this.controlName) ?? null;
  }

  onToggleChange(checked: boolean): void {
    this.toggleChanged.emit(checked);
  }

  getErrorMessage(): string | null {
    const control = this.control;

    if (!control || !control.touched) {
      return null;
    }

    const matchedError = this.validationErrors.find(
      error => control.hasError(error.type)
    );

    return matchedError ? matchedError.message : null;
  }
}
