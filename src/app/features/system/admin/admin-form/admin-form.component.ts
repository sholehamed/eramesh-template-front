import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { Component, DestroyRef, inject, Input, OnChanges, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { EMPTY, finalize, Observable, Subscription, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../../shared/components/base-form.component';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog.component';
import { CustomInputComponent } from '../../../../shared/components/input-string.component';
import { PageHeaderComponent } from '../../../../shared/components/grid-components';
import { createSystemUiAccessState } from '../../../../shared/services/system-ui-access.service';
import { AdminLifecycle, AdminsService } from '../admins.service';

@Component({
  selector: 'app-admin-form',
  imports: [LoadingButtonComponent, SkeletonComponent, ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, PageHeaderComponent],
  templateUrl: './admin-form.component.html',
})
export class AdminFormComponent extends BaseFormComponent implements OnChanges, OnInit {
  readonly uiAccess = createSystemUiAccessState();
  ngOnInit(): void { this.uiAccess.load(); }
  get canSubmit(): boolean { return this.uiAccess.allows(this.editing ? 'system.admins.edit' : 'system.admins.create'); }
  get canChangeState(): boolean { return this.canChangeLifecycle && this.uiAccess.allows('system.admins.action.change-state'); }
  get canChangeLock(): boolean { return this.canChangeLifecycle && this.uiAccess.allows('system.admins.action.change-lock'); }
  override backUrl = ['/system/admins'];
  @Input() userId?: string;
  private readonly service = inject(AdminsService);
  private readonly destroyRef = inject(DestroyRef);
  private readRequest?: Subscription;
  private writeRequest?: Subscription;
  readonly error = signal('');
  readonly notice = signal('');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly lifecycleAction = signal<'state' | 'lock' | null>(null);
  readonly needsReload = signal(false);
  readonly account = signal<AdminLifecycle | null>(null);
  get editing(): boolean { return !!this.userId; }
  override form = new FormGroup({
    userName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{2,99}$/)] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(256)] }),
  });
  readonly requiredErrors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار واردشده معتبر نیست.' }, { type: 'maxlength', message: 'مقدار بیش از حد طولانی است.' }];
  readonly emailErrors = [...this.requiredErrors, { type: 'email', message: 'ایمیل معتبر وارد کنید.' }];

  ngOnChanges(): void {
    this.readRequest?.unsubscribe();
    this.writeRequest?.unsubscribe();
    this.isSaving = false;
    this.lifecycleAction.set(null); this.busy.set(false);
    this.loading.set(false);
    this.account.set(null);
    this.notice.set('');
    this.needsReload.set(false);
    this.error.set('');
    this.form.reset();
    if (this.userId) this.reload();
    else this.syncForm();
  }

  private syncForm(): void {
    if (this.loading() || this.busy() || (this.editing && (!this.account() || this.needsReload()))) {
      this.form.disable();
      return;
    }
    this.form.enable();
    if (this.editing) this.form.controls.userName.disable();
  }

  private accept(view: AdminLifecycle | null, id: string): boolean {
    if (!view || view.id !== id || typeof view.version !== 'string' || !view.version.trim() ||
        view.version.length > 128 || typeof view.userName !== 'string' ||
        typeof view.isActive !== 'boolean' || typeof view.isLockedOut !== 'boolean') return false;
    this.account.set(view);
    this.form.reset({
      userName: view.userName, firstName: view.firstName ?? '', lastName: view.lastName ?? '', email: view.email ?? '',
    });
    this.needsReload.set(false);
    return true;
  }

  reload(): void {
    const id = this.userId;
    if (!id || this.busy() || this.loading()) return;
    this.error.set('');
    this.notice.set('');
    this.loading.set(true);
    this.account.set(null);
    this.syncForm();
    this.readRequest = this.service.lifecycle(id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.userId === id) { this.loading.set(false); this.syncForm(); }
    })).subscribe({
      next: view => {
        if (this.userId !== id) return;
        if (!this.accept(view, id)) {
          this.needsReload.set(true);
          this.error.set('اطلاعات یا نسخه حساب معتبر نیست.');
        }
      },
      error: err => {
        if (this.userId !== id) return;
        this.needsReload.set(true);
        this.error.set(err.status === 401 || err.status === 403 ?
          'مدیریت این حساب مجاز یا فعال نیست.' : 'دریافت اطلاعات حساب ناموفق بود.');
      },
    });
  }

  submit(): void {
    if (!this.canSubmit || this.busy() || this.loading() || this.needsReload()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.form.pending || this.form.disabled) return;
    const id = this.userId;
    if (id) {
      const current = this.account();
      if (!current) return;
      const { firstName, lastName, email } = this.form.getRawValue();
      this.writeLifecycle(id, () => this.service.updateProfile(id, {
        firstName, lastName, email, expectedVersion: current.version,
      }), 'پروفایل ذخیره شد.');
      return;
    }

    this.error.set('');
    this.isSaving = true;
    this.busy.set(true);
    this.syncForm();
    this.writeRequest = this.service.create(this.form).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (!this.editing) { this.isSaving = false; this.lifecycleAction.set(null); this.busy.set(false); this.syncForm(); }
    })).subscribe({
      next: account => {
        if (this.editing) return;
        if (!account?.id || account.isActive !== false) {
          this.error.set('پاسخ ایجاد حساب معتبر نیست. فهرست را بررسی کنید.');
          return;
        }
        this.form.markAsPristine();
        this.back();
      },
      error: err => this.error.set(err.status === 409 ? 'نام کاربری یا ایمیل تکراری است.' :
        err.status === 403 ? 'ایجاد مدیر مجاز یا فعال نیست.' :
        'ایجاد حساب تأیید نشد. پیش از تلاش مجدد فهرست را بررسی کنید.'),
    });
  }

  get canChangeLifecycle(): boolean {
    return this.canSubmit && !!this.account() && !this.busy() && !this.loading() && !this.needsReload() && !this.form.dirty;
  }

  changeState(): void {
    const current = this.account();
    if (!this.canChangeState || !current || !this.userId) return;
    const id = this.userId;
    const desired = !current.isActive;
    this.confirmMutation(id, 'state', desired ? 'فعال‌سازی مجدد حساب' : 'تعلیق حساب',
      desired ? 'فقط حسابی که قبلاً ورود اولیه را تکمیل کرده باشد قابل فعال‌سازی مجدد است.' : 'حساب تعلیق و اعتبار نشست‌های قبلی تغییر می‌کند.',
      () => this.service.setState(id, desired, current.version), 'وضعیت حساب به‌روز شد.');
  }

  changeLock(): void {
    const current = this.account();
    if (!this.canChangeLock || !current?.isActive || !this.userId) return;
    const id = this.userId;
    const desired = !current.isLockedOut;
    this.confirmMutation(id, 'lock', desired ? 'قفل حساب' : 'باز کردن قفل حساب',
      desired ? 'دسترسی ورود این حساب مسدود می‌شود.' : 'قفل ورود و شمارنده تلاش‌های ناموفق پاک می‌شود.',
      () => this.service.setLock(id, desired, current.version), 'وضعیت قفل به‌روز شد.');
  }

  private confirmMutation(id: string, action: 'state' | 'lock', title: string, message: string, request: () => Observable<AdminLifecycle>, success: string): void {
    this.lifecycleAction.set(action);
    this.writeLifecycle(id, () => this.dialog.open(ConfirmDialogComponent, {
      width: '400px', data: { title, message, acceptLabel: 'تأیید', cancelLabel: 'انصراف' },
    }).afterClosed().pipe(switchMap(confirmed => confirmed === true && this.userId === id ? request() : EMPTY)), success);
  }

  private writeLifecycle(id: string, request: () => Observable<AdminLifecycle>, success: string): void {
    if (this.busy() || this.loading() || this.needsReload() || this.userId !== id) return;
    this.error.set('');
    this.notice.set('');
    this.isSaving = true;
    this.busy.set(true);
    this.syncForm();
    this.writeRequest = request().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.userId === id) { this.isSaving = false; this.lifecycleAction.set(null); this.busy.set(false); this.syncForm(); }
    })).subscribe({
      next: view => {
        if (this.userId !== id) return;
        if (this.accept(view, id)) this.notice.set(success);
        else {
          this.needsReload.set(true);
          this.error.set('نتیجه عملیات تأیید نشد؛ حساب را دوباره بارگذاری کنید.');
        }
      },
      error: err => {
        if (this.userId !== id) return;
        this.needsReload.set(err.status !== 400);
        this.error.set(err.status === 409 ? 'تعارض نسخه یا ایمیل تکراری؛ ابتدا حساب را دوباره بارگذاری کنید.' :
          err.status === 401 || err.status === 403 ? 'این عملیات مجاز نیست یا حساب شرایط لازم را ندارد.' :
          err.status === 400 ? 'مقادیر فرم معتبر نیستند.' : 'نتیجه عملیات مشخص نیست؛ پیش از تلاش مجدد حساب را بارگذاری کنید.');
      },
    });
  }
}
