import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { MemberProfile, MembersService } from './members.service';

@Component({
  selector: 'app-workspace-member-profile',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule],
  template: `
    <app-page-header />
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (busy()) { <p role="status">در حال پردازش...</p> }
    @if (profile(); as member) {
      <mat-card class="mb-25 border-radius"><mat-card-content>
        <p>نام کاربری: {{ member.userName }}</p>
        <p>این فرم فقط مشخصات نام عضو را تغییر می‌دهد.</p>
        <form [formGroup]="form" (ngSubmit)="save()">
          <app-custom-input controlName="firstName" label="نام" [validationErrors]="errors" />
          <app-custom-input controlName="lastName" label="نام خانوادگی" [validationErrors]="errors" />
          <button mat-flat-button type="submit" [disabled]="busy() || blocked() || form.invalid || !form.dirty">ذخیره</button>
          <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button>
        </form>
      </mat-card-content></mat-card>
    } @else { <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button> }
  `,
})
export class MemberProfileComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/members'];
  private readonly service = inject(MembersService);
  private readonly destroyRef = inject(DestroyRef);
  readonly profile = signal<MemberProfile | null>(null);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  override form = new FormGroup({
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
  });
  readonly errors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار معتبر نیست.' },
    { type: 'maxlength', message: 'حداکثر ۸۰ کاراکتر.' }];
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('memberId') ?? '';
    this.busy.set(true);
    this.service.capabilities().pipe(switchMap(caps => this.service.profile(id, caps)),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
        next: profile => {
          this.profile.set(profile);
          this.form.reset({ firstName: profile.firstName ?? '', lastName: profile.lastName ?? '' });
        },
        error: () => this.error.set('عضو یا مجوز ویرایش در مستأجر جاری تأیید نشد.'),
      });
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  save(): void {
    this.form.markAllAsTouched();
    const profile = this.profile();
    if (!profile || this.form.invalid || !this.form.dirty || this.busy() || this.blocked()) return;
    this.busy.set(true);
    this.isSaving = true;
    this.error.set('');
    const value = this.form.getRawValue();
    this.form.disable({ emitEvent: false });
    this.service.updateProfile(profile, value).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false); this.isSaving = false;
      if (!this.blocked()) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: () => {
        this.form.markAsPristine(); this.busy.set(false); this.isSaving = false;
        this.back();
      },
      error: err => {
        if (err.status !== 400) this.blocked.set(true);
        this.error.set(err.status === 400 ? 'مقادیر فرم معتبر نیستند.' :
          err.status === 409 ? 'عضو تغییر کرده است؛ به فهرست بازگردید و دوباره باز کنید.' :
          'نتیجه ذخیره یا مجوز تأیید نشد؛ قبل از تلاش دوباره وضعیت عضو را بررسی کنید.');
      },
    });
  }
}
