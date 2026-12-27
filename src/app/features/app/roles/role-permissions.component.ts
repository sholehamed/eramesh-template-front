import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, catchError, filter, finalize, forkJoin, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomCheckboxComponent } from '../../../shared/components/form-components';
import { ConfirmDialogComponent, PageHeaderComponent } from '../../../shared/components/grid-components';
import { RoleCapabilities, RolePermissionItem, RolePermissionMatrix, RolesService } from './roles.service';

@Component({
  selector: 'app-workspace-role-permissions',
  imports: [ReactiveFormsModule, CustomCheckboxComponent, PageHeaderComponent, MatButtonModule, MatCardModule, MatDialogModule],
  templateUrl: './role-permissions.component.html',
})
export class RolePermissionsComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/roles'];
  override form = new FormRecord<FormControl<boolean>>({});
  private readonly service = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly matrix = signal<RolePermissionMatrix | null>(null);
  readonly caps = signal<RoleCapabilities | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    this.route.paramMap.pipe(switchMap(params => {
      this.matrix.set(null);
      this.caps.set(null);
      this.error.set('');
      this.blocked.set(false);
      this.loading.set(true);
      this.form = new FormRecord<FormControl<boolean>>({});
      return forkJoin({ matrix: this.service.permissionMatrix(params.get('roleId') ?? ''),
        caps: this.service.capabilities() }).pipe(catchError(() => {
        this.error.set('دریافت دسترسی‌های نقش یا تأیید مجوز ناموفق بود.');
        return EMPTY;
      }), finalize(() => this.loading.set(false)));
    }), takeUntilDestroyed(this.destroyRef)).subscribe(({ matrix, caps }) => {
      this.matrix.set(matrix);
      this.caps.set(caps);
      matrix.permissions.forEach((item, index) => this.form.addControl(this.controlKey(index),
        new FormControl(item.granted, { nonNullable: true })));
      if (!this.canEdit()) this.form.disable({ emitEvent: false });
      this.form.markAsPristine();
    });
  }
  controlKey(index: number): string { return 'permission' + index; }
  label(item: RolePermissionItem): string {
    return item.name + (item.kind === 'PAGE' ? ' — صفحه' : ' — عملیات') + (item.registered ? '' : ' — ثبت یا فعال نشده');
  }
  canEdit(): boolean { return !this.blocked() && this.service.canEditPermissions(this.matrix(), this.caps()); }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  submit(): void {
    const matrix = this.matrix();
    if (!matrix || !this.canEdit() || this.busy() || !this.form.dirty) return;
    const values = this.form.getRawValue();
    const codes = matrix.permissions.filter((_, i) => values[this.controlKey(i)] === true).map(item => item.code);
    const removed = matrix.permissions.filter(item => item.granted && !codes.includes(item.code)).length;
    const added = matrix.permissions.filter(item => !item.granted && codes.includes(item.code)).length;
    if (!added && !removed) { this.form.markAsPristine(); return; }
    this.busy.set(true);
    this.isSaving = true;
    this.error.set('');
    this.form.disable({ emitEvent: false });
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'تأیید دسترسی‌های نقش',
      message: codes.length === 0 ? 'تمام دسترسی‌های مستقیم این نقش حذف خواهند شد. ادامه می‌دهید؟' :
        'دسترسی‌های افزوده: ' + added + '، دسترسی‌های حذف‌شده: ' + removed + '. تغییرات اعمال شوند؟',
      acceptLabel: 'تأیید و ذخیره', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true), switchMap(() => this.canEdit() ?
      this.service.replacePermissions(matrix, codes) : EMPTY), takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        this.isSaving = false;
        if (this.canEdit()) this.form.enable({ emitEvent: false });
      })).subscribe({
        next: result => {
          if (!result || typeof result.version !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(result.version)) {
            this.blocked.set(true);
            this.error.set('نتیجه ذخیره‌سازی تأیید نشد؛ نقش را دوباره از فهرست باز کنید.');
            return;
          }
          this.form.markAsPristine();
          this.busy.set(false);
          this.isSaving = false;
          this.back();
        },
        error: err => {
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'دسترسی‌ها یا کاتالوگ تغییر کرده‌اند؛ نقش را دوباره باز کنید.' :
            err.status === 401 || err.status === 403 ? 'مجوز تغییر دسترسی‌ها تأیید نشد.' :
            'ذخیره‌سازی تأیید نشد؛ پیش از تلاش مجدد نقش را دوباره بررسی کنید.');
        },
      });
  }
}
