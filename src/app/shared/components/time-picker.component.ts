import { Component, forwardRef, Input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Local wall time as HH:mm. Date and timezone conversion belong to the caller. */
@Component({
  selector: 'app-time-picker',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerComponent), multi: true }],
  template: `
    <div class="clock" dir="ltr" role="group" [attr.aria-label]="label">
      <select #h [disabled]="disabled" [attr.aria-label]="'ساعت ' + label"
        (blur)="touch()" (change)="choose(+h.value, minute ?? 0)">
        <option disabled value="" [selected]="hour === null">––</option>
        @for (n of hours; track n) { <option [value]="n" [selected]="hour === n">{{ digits[n] }}</option> }
      </select>
      <span aria-hidden="true">:</span>
      <select #m [disabled]="disabled" [attr.aria-label]="'دقیقه ' + label"
        (blur)="touch()" (change)="choose(hour ?? 0, +m.value)">
        <option disabled value="" [selected]="minute === null">––</option>
        @for (n of minutes; track n) { <option [value]="n" [selected]="minute === n">{{ digits[n] }}</option> }
      </select>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>
      </svg>
    </div>
  `,
  styles: `
    :host { display: grid; min-width: 0; }
    .clock { display: flex; align-items: center; gap: 3px; padding: 3px 8px 3px 3px;
      border: 1px solid var(--borderColor); border-radius: var(--radius-control);
      background: var(--surfaceColor); color: var(--headingColor); }
    .clock:focus-within { border-color: var(--primaryColor); }
    select { flex: 1; min-width: 52px; min-height: 44px; cursor: pointer; font: inherit;
      text-align: center; color: inherit; background: var(--surfaceColor); border: 0;
      border-radius: var(--radius-control); }
    select:enabled:hover { background: color-mix(in srgb, var(--primaryColor) 10%, var(--surfaceColor)); }
    option { color: var(--headingColor); background: var(--surfaceColor); }
    select:focus-visible { outline: 2px solid var(--primaryColor); }
    select:disabled { cursor: not-allowed; }
  `,
})
export class TimePickerComponent implements ControlValueAccessor {
  @Input() label = 'زمان';
  readonly minutes = Array.from({ length: 60 }, (_, i) => i);
  readonly hours = this.minutes.slice(0, 24);
  readonly digits = this.minutes.map(n => n.toLocaleString('fa-IR', { minimumIntegerDigits: 2 }));
  hour: number | null = null;
  minute: number | null = null;
  disabled = false;
  private change: (value: string) => void = () => {};
  touch: () => void = () => {};

  writeValue(value: string | null): void {
    const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
    this.hour = parts ? Number(parts[1]) : null;
    this.minute = parts ? Number(parts[2]) : null;
  }

  registerOnChange(fn: (value: string) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.touch = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }

  choose(hour: number, minute: number): void {
    if (this.disabled || !this.hours.includes(hour) || !this.minutes.includes(minute)) return;
    this.hour = hour;
    this.minute = minute;
    this.change(String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0'));
  }
}
