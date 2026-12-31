import { Component, forwardRef, Input } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatDatepickerIntl, MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import moment from 'jalali-moment';
import { provideJalaliDateAdapter } from '../util/JalaliDateAdapter';

import { TimePickerComponent } from './time-picker.component';

@Component({
  selector: 'app-jalali-date-time',
  standalone: true,
  imports: [FormsModule, TimePickerComponent, MatDatepickerModule, MatFormFieldModule, MatInputModule],
  providers: [
    ...provideJalaliDateAdapter(),
    { provide: MatDatepickerIntl, useFactory: () => Object.assign(new MatDatepickerIntl(), {
      calendarLabel: 'تقویم شمسی', openCalendarLabel: 'باز کردن تقویم', closeCalendarLabel: 'بستن تقویم',
      prevMonthLabel: 'ماه قبل', nextMonthLabel: 'ماه بعد', prevYearLabel: 'سال قبل', nextYearLabel: 'سال بعد',
      prevMultiYearLabel: 'سال‌های قبل', nextMultiYearLabel: 'سال‌های بعد',
      switchToMonthViewLabel: 'انتخاب تاریخ', switchToMultiYearViewLabel: 'انتخاب سال و ماه',
    }) },
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => JalaliDateTimeComponent), multi: true },
  ],
  template: `
    <fieldset [disabled]="disabled">
      <legend>{{ label }}</legend>
      <div class="fields">
        <mat-form-field subscriptSizing="dynamic">
          <input matInput readonly dir="ltr" [matDatepicker]="calendar" [value]="day"
            [disabled]="disabled" [attr.aria-label]="'تاریخ ' + label" placeholder="انتخاب تاریخ"
            (click)="calendar.open()" (blur)="touch()" (dateChange)="setDay($event.value)" />
          <mat-datepicker-toggle matIconSuffix [for]="calendar" />
          <mat-datepicker #calendar (closed)="touch()" />
        </mat-form-field>
        <app-time-picker [label]="label" [disabled]="disabled" [ngModel]="localTime"
          [ngModelOptions]="{ standalone: true }" (ngModelChange)="onTimeChange($event)"
          (focusout)="touch()" />
      </div>
      <small class="zone">زمان محلی دستگاه <bdi dir="ltr">{{ timeZone }}</bdi></small>
      @if (invalidTime) { <small role="alert">این ساعت در تاریخ انتخابی وجود ندارد.</small> }
    </fieldset>
  `,
  styles: `
    :host { display: block; min-width: 0; container-type: inline-size; }
    fieldset { margin: 0 0 16px; padding: 0; border: 0; min-width: 0; }
    legend { float: none; width: auto; color: var(--headingColor); font: 500 13px/1.6 var(--fontFamily); margin: 0 0 8px; }
    .fields { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: stretch; }
    mat-form-field { width: 100%; min-width: 0; }
    input { cursor: pointer; color: var(--headingColor); text-align: center; }
    mat-form-field:focus-within { outline: 2px solid var(--primaryColor) !important; outline-offset: 2px; }
    .zone { display: block; margin-block-start: 4px; color: var(--headingColor); font-size: 0.8rem; }
    small { color: var(--errorColor); }
    @container (max-width: 335px) { .fields { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class JalaliDateTimeComponent implements ControlValueAccessor {
  @Input() label = '';
  readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  get localTime(): string {
    return String(this.hour).padStart(2, '0') + ':' + String(this.minute).padStart(2, '0');
  }

  onTimeChange(time: string): void {
    this.setTime(Number(time.slice(0, 2)), Number(time.slice(3)));
  }

  day: moment.Moment | null = null;
  hour = 0;
  minute = 0;
  disabled = false;
  invalidTime = false;
  private change: (value: string) => void = () => {};
  touch: () => void = () => {};

  writeValue(iso: string | null): void {
    const date = iso ? new Date(iso) : null;
    this.day = date && Number.isFinite(date.getTime()) ? moment(date).locale('fa') : null;
    this.hour = this.day ? this.day.toDate().getHours() : 0;
    this.minute = this.day ? this.day.toDate().getMinutes() : 0;
    this.invalidTime = false;
  }

  registerOnChange(fn: (value: string) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.touch = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }

  setDay(day: moment.Moment | null): void {
    this.day = day;
    this.setTime(this.hour, this.minute);
  }

  setTime(hour: number, minute: number): void {
    this.hour = hour;
    this.minute = minute;
    const date = this.day?.toDate();
    if (!date) { this.change(''); return; }
    date.setHours(hour, minute, 0, 0);
    this.invalidTime = date.getHours() !== hour || date.getMinutes() !== minute;
    this.change(this.invalidTime ? '' : date.toISOString());
  }
}
