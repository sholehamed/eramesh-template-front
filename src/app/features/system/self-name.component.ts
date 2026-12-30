import { LoadingButtonComponent } from '../../shared/components/loading-button.component';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { AuthService, SelfName } from '../../shared/services/auth.service';
import { CustomInputComponent } from '../../shared/components/input-string.component';

@Component({
  selector: 'app-self-name',
  standalone: true,
  imports: [LoadingButtonComponent, ReactiveFormsModule, MatButtonModule, CustomInputComponent],
  template: `
    @if (saved(); as name) {
      @if (editing()) {
        <form class="mt-3" [formGroup]="form" (ngSubmit)="save()">
          <app-custom-input label="نام" controlName="firstName" [validationErrors]="errors" />
          <app-custom-input label="نام خانوادگی" controlName="lastName" [validationErrors]="errors" />
          <div class="form-actions">
            <app-loading-button type="submit" [loading]="busy()" label="ذخیره"
              loadingLabel="در حال ذخیره…" [disabled]="form.invalid || !form.dirty" />
            <button mat-stroked-button type="button" [disabled]="busy()" (click)="cancel()">انصراف</button>
          </div>
        </form>
      } @else {
        <button mat-button type="button" (click)="edit(name)">ویرایش نام</button>
      }
    }
    @if (notice()) { <p role="status">{{ notice() }}</p> }
  `
})
export class SelfNameComponent {
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  readonly displayName = output<string>();
  readonly saved = signal<SelfName | null>(null);
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly notice = signal('');
  readonly errors = [{type:'required', message:'این فیلد الزامی است.'}, {type:'pattern', message:'نام معتبر وارد کنید.'}, {type:'maxlength', message:'حداکثر ۸۰ نویسه مجاز است.'}];
  private readonly rules = [Validators.required, Validators.maxLength(80), Validators.pattern(/\S/)];
  readonly form = new FormGroup({
    firstName: new FormControl('', {nonNullable:true, validators:this.rules}),
    lastName: new FormControl('', {nonNullable:true, validators:this.rules}),
  });

  constructor() {
    this.auth.readSelfName().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { if (value?.version) this.accept(value); },
      error: err => {
        if (![403,404].includes(err.status)) this.notice.set('امکان ویرایش نام در دسترس نیست.');
      },
    });
  }

  private accept(value: SelfName) {
    this.saved.set(value);
    const name = [value.firstName, value.lastName].filter(Boolean).join(' ');
    if (name) this.displayName.emit(name);
  }

  edit(value: SelfName) {
    this.form.reset({firstName:value.firstName ?? '', lastName:value.lastName ?? ''});
    this.notice.set('');
    this.editing.set(true);
  }

  cancel() { this.editing.set(false); this.notice.set(''); }

  save() {
    const current = this.saved();
    if (!current || !this.editing() || this.busy() || this.form.invalid || !this.form.dirty) return;
    const {firstName, lastName} = this.form.getRawValue();
    this.busy.set(true);
    this.form.disable();
    this.auth.updateSelfName(firstName.trim(), lastName.trim(), current.version)
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: value => {
          this.busy.set(false);
          this.form.enable();
          this.accept(value);
          this.editing.set(false);
          this.notice.set('نام ذخیره شد.');
        },
        error: err => {
          this.busy.set(false);
          this.form.enable();
          this.notice.set(err.status === 409 ? 'اطلاعات تغییر کرده است. صفحه را دوباره بارگذاری کنید.' : 'ذخیره نام انجام نشد.');
        },
      });
  }
}
