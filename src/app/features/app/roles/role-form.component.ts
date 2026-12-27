import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, Observable, filter, finalize, forkJoin, of, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { ConfirmDialogComponent, PageHeaderComponent } from '../../../shared/components/grid-components';
import { RoleCapabilities, RoleRow, RolesService } from './roles.service';

const roleField = (name: boolean): ValidatorFn => control => {
  const value = String(control.value ?? '').trim();
  if (name && value.length < 2) return { minlength: true };
  if (value.length > (name ? 100 : 500)) return { maxlength: true };
  if (/\p{Cc}/u.test(value) || (name && ['OWNER', 'SUPERADMIN', 'SYSTEMADMIN'].includes(value.toUpperCase()))) return { pattern: true };
  return null;
};

@Component({
  selector: 'app-workspace-role-form',
  imports: [ReactiveFormsModule, CustomInputComponent, PageHeaderComponent, MatButtonModule, MatCardModule, MatDialogModule],
  templateUrl: './role-form.component.html',
})
export class RoleFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/roles'];
  readonly service = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly caps = signal<RoleCapabilities | null>(null);
  readonly row = signal<RoleRow | null>(null);
  readonly editing = signal(false);
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  override form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [roleField(true)] }),
    description: new FormControl('', { nonNullable: true, validators: [roleField(false)] }),
  });
  readonly errors = [{ type: 'minlength', message: 'نام نقش حداقل دو نویسه باشد.' },
    { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است.' },
    { type: 'pattern', message: 'مقدار یا نام رزروشده معتبر نیست.' }];
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    this.route.paramMap.pipe(switchMap(params => {
      const id = params.get('roleId');
      this.editing.set(id !== null);
      this.ready.set(false);
      this.error.set('');
      this.row.set(null);
      this.caps.set(null);
      this.form.reset();
      return forkJoin({ caps: this.service.capabilities(), row: id ? this.service.detail(id) : of(null) });
    }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ caps, row }) => {
        this.caps.set(caps);
        this.row.set(row);
        if (row) this.form.reset({ name: row.name, description: row.description ?? '' });
        const allowed = this.editing() ? this.service.canTarget(row) &&
          (this.service.allows('UPDATE', caps) || this.service.allows('CHANGE-STATE', caps)) : this.service.allows('CREATE', caps);
        if (!allowed) { this.error.set('مجوز مدیریت این نقش تأیید نشد.'); return; }
        if (!this.canSave()) this.form.disable({ emitEvent: false });
        else this.form.enable({ emitEvent: false });
        this.ready.set(true);
      },
      error: () => this.error.set('دریافت نقش یا تأیید مجوز ناموفق بود.'),
    });
  }
  canSave(): boolean {
    return this.editing() ? this.service.canTarget(this.row()) && this.service.allows('UPDATE', this.caps()) :
      this.service.allows('CREATE', this.caps());
  }
  canChangeState(): boolean {
    return this.service.canTarget(this.row()) && this.service.allows('CHANGE-STATE', this.caps());
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  submit(): void {
    this.form.markAllAsTouched();
    if (!this.ready() || this.busy() || this.form.invalid || !this.canSave()) return;
    const value = this.form.getRawValue();
    const row = this.row();
    this.run(() => this.service.save(value, row ?? undefined), row);
  }
  changeState(): void {
    const row = this.row();
    if (!row || !this.ready() || this.busy() || this.form.dirty || !this.canChangeState()) return;
    const desired = !row.isActive;
    this.run(() => this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'تغییر وضعیت نقش', message: desired ? 'نقش فعال شود؟' : 'نقش غیرفعال شود؟ دسترسی اعضای وابسته ممکن است تغییر کند.',
      acceptLabel: 'تأیید', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => this.canChangeState() ? this.service.changeState(row, desired) : EMPTY)), row);
  }
  private run(send: () => Observable<RoleRow>, target: RoleRow | null): void {
    this.error.set('');
    this.busy.set(true);
    this.isSaving = true;
    this.form.disable({ emitEvent: false });
    send().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false);
      this.isSaving = false;
      if (this.ready() && this.canSave()) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: result => {
        if (!result?.id || result.isOwner !== false || (target && result.id !== target.id)) {
          this.ready.set(false);
          this.error.set('نتیجه عملیات تأیید نشد؛ فهرست را دوباره بررسی کنید.');
          return;
        }
        this.form.markAsPristine();
        this.busy.set(false);
        this.isSaving = false;
        this.back();
      },
      error: err => {
        if (err.status !== 400) this.ready.set(false);
        this.error.set(err.status === 400 ? 'مقادیر فرم معتبر نیستند.' :
          err.status === 409 ? 'تعارض رخ داده است؛ نقش را دوباره از فهرست باز کنید.' :
          err.status === 401 || err.status === 403 ? 'مجوز عملیات تأیید نشد.' :
          'نتیجه عملیات مشخص نیست؛ پیش از تلاش مجدد فهرست را بررسی کنید.');
      },
    });
  }
}
