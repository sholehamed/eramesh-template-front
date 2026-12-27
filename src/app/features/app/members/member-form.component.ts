import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { MemberCapabilities, MembersService } from './members.service';

@Component({
  selector: 'app-workspace-member-form',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule],
  templateUrl: './member-form.component.html',
})
export class MemberFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/members'];
  readonly service = inject(MembersService);
  private readonly destroyRef = inject(DestroyRef);
  readonly caps = signal<MemberCapabilities | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  override form = new FormGroup({
    userName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{2,99}$/)] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(256)] }),
  });
  readonly errors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار واردشده معتبر نیست.' },
    { type: 'maxlength', message: 'مقدار بیش از حد طولانی است.' }, { type: 'email', message: 'ایمیل معتبر نیست.' }];
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    this.service.capabilities().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: caps => { this.caps.set(caps); if (!this.service.allows('CREATE', caps)) this.error.set('مجوز ایجاد عضو تأیید نشد.'); },
      error: () => this.error.set('مجوز ایجاد عضو تأیید نشد.'),
    });
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy() || !this.service.allows('CREATE', this.caps())) return;
    this.error.set('');
    this.isSaving = true;
    this.busy.set(true);
    const value = this.form.getRawValue();
    this.form.disable({ emitEvent: false });
    this.service.create(value).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.isSaving = false;
      this.busy.set(false);
      this.form.enable({ emitEvent: false });
    })).subscribe({
      next: row => {
        if (!row?.id || row.isActive !== false) { this.error.set('ایجاد عضو تأیید نشد؛ ابتدا فهرست را بررسی کنید.'); return; }
        this.form.markAsPristine();
        this.isSaving = false;
        this.busy.set(false);
        this.back();
      },
      error: err => this.error.set(err.status === 409 ? 'نام کاربری یا ایمیل تکراری است یا ظرفیت تکمیل شده.' :
        err.status === 400 ? 'مقادیر فرم معتبر نیستند.' :
        err.status === 401 || err.status === 403 ? 'مجوز ایجاد عضو تأیید نشد.' :
        'نتیجه ایجاد مشخص نیست؛ پیش از تلاش مجدد فهرست را بررسی کنید.'),
    });
  }
}
