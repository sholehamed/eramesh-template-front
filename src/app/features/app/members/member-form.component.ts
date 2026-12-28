import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, Observable, Subscription, filter, finalize, map, of, switchMap, timer } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { ConfirmDialogComponent, PageHeaderComponent } from '../../../shared/components/grid-components';
import { InitialPassword, MemberCapabilities, MemberRow, MembersService } from './members.service';
import { MemberSecret, toMemberSecret } from './member-secret';
import { MemberSecretComponent } from './member-secret.component';

@Component({
  selector: 'app-workspace-member-form',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule, MatDialogModule, MemberSecretComponent],
  templateUrl: './member-form.component.html',
})
export class MemberFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/members'];
  readonly service = inject(MembersService);
  private readonly destroyRef = inject(DestroyRef);
  readonly caps = signal<MemberCapabilities | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly completed = signal(false);
  readonly notice = signal('');
  readonly secret = signal<MemberSecret | null>(null);
  private expiry?: Subscription;
  override form = new FormGroup({
    userName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{2,99}$/)] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(256)] }),
  });
  readonly errors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار واردشده معتبر نیست.' },
    { type: 'maxlength', message: 'مقدار بیش از حد طولانی است.' }, { type: 'email', message: 'ایمیل معتبر نیست.' }];
  constructor() {
    super(inject(MatDialog));
    this.destroyRef.onDestroy(() => this.clearSecret());
  }
  ngOnInit(): void {
    this.service.capabilities().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: caps => { this.caps.set(caps); if (!this.service.allows('CREATE', caps)) this.error.set('مجوز ایجاد عضو تأیید نشد.'); },
      error: () => this.error.set('مجوز ایجاد عضو تأیید نشد.'),
    });
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  submit(issuePassword = false): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy() || this.blocked() || this.completed() ||
        !this.service.allows('CREATE', this.caps()) ||
        (issuePassword && !this.service.canCreateWithInitialPassword(this.caps()))) return;
    this.error.set('');
    this.notice.set('');
    this.isSaving = true;
    this.busy.set(true);
    const value = this.form.getRawValue();
    this.form.disable({ emitEvent: false });
    const send = (): Observable<{ row: MemberRow | null; credential: InitialPassword | null }> =>
      issuePassword ? this.service.createWithInitialPassword(value).pipe(map(result =>
        ({ row: result?.member ?? null, credential: result ?? null }))) :
        this.service.create(value).pipe(map(row => ({ row, credential: null })));
    const confirmed = issuePassword ?
      this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
        title: 'ایجاد عضو همراه با رمز موقت',
        message: 'حساب غیرفعال و رمز یک‌بارمصرف در یک عملیات ایجاد می‌شوند. رمز فقط یک‌بار نمایش داده می‌شود.',
        acceptLabel: 'ایجاد و صدور رمز', cancelLabel: 'انصراف',
      } }).afterClosed().pipe(filter(ok => ok === true)) : of(true);
    confirmed.pipe(switchMap(() => issuePassword && !this.service.canCreateWithInitialPassword(this.caps()) ?
      EMPTY : send()), takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.isSaving = false;
        this.busy.set(false);
        if (!this.completed() && !this.blocked()) this.form.enable({ emitEvent: false });
      })).subscribe({
        next: ({ row, credential }) => {
          if (!row || typeof row.id !== 'string' || row.id.length !== 36 ||
              !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id) ||
              row.id === '00000000-0000-0000-0000-000000000000' ||
              row.isActive !== false || row.userName !== value.userName.trim()) {
            this.blocked.set(true);
            this.error.set('ایجاد عضو تأیید نشد؛ پیش از تلاش مجدد فهرست را بررسی کنید.');
            return;
          }
          this.completed.set(true);
          this.form.markAsPristine();
          this.form.reset();
          if (!issuePassword) {
            this.isSaving = false;
            this.busy.set(false);
            this.back();
            return;
          }
          // The server reports the actual persisted allocation, not a branch
          // guessed from the browser's cached workspace or the main-branch label.
          if (typeof row.autoAssignedBranchId === 'string' &&
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.autoAssignedBranchId) &&
              row.autoAssignedBranchId !== '00000000-0000-0000-0000-000000000000')
            this.notice.set('عضو به تنها شعبه اصلی تخصیص داده شد.');
          else if (row.autoAssignedBranchId === null)
            this.notice.set('عضو بدون تخصیص شعبه ایجاد شد؛ در صورت نیاز تخصیص را از صفحه اعضای شعبه انجام دهید.');
          const secret = toMemberSecret(credential, row.userName);
          if (!secret) {
            this.error.set('عضو ایجاد شده است، اما رمز معتبر دریافت نشد؛ برای بررسی به فهرست اعضا بازگردید.');
            return;
          }
          this.secret.set(secret);
          this.expiry = timer(Math.max(0, Date.parse(secret.expiresAtUtc) - Date.now()))
            .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
              this.clearSecret();
              this.notice.set('زمان اعتبار رمز موقت پایان یافت. برای بررسی به فهرست اعضا بازگردید.');
            });
        },
        error: err => {
          // A lost response can conceal a committed creation. Never fall back to
          // ordinary create or reissue the credential automatically.
          if (err.status !== 400 && err.status !== 409) this.blocked.set(true);
          this.error.set(err.status === 409 ? 'نام کاربری یا ایمیل تکراری است یا ظرفیت تکمیل شده.' :
            err.status === 400 ? 'مقادیر فرم معتبر نیستند.' :
            err.status === 401 || err.status === 403 ? 'مجوز ایجاد عضو تأیید نشد.' :
            err.status === 404 ? 'قابلیت صدور رمز اولیه در دسترس نیست؛ فهرست اعضا را بررسی کنید.' :
            'نتیجه ایجاد مشخص نیست؛ پیش از تلاش مجدد فهرست را بررسی کنید.');
        },
      });
  }
  dismissSecret(): void {
    this.clearSecret();
    this.notice.set('رمز از صفحه پاک شد. برای ادامه به فهرست اعضا بازگردید.');
  }
  private clearSecret(): void {
    this.expiry?.unsubscribe();
    this.expiry = undefined;
    this.secret.set(null);
  }
}
