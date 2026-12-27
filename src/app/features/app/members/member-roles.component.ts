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
import { MemberCapabilities, MemberRoleItem, MemberRoleMatrix, MembersService } from './members.service';

@Component({
  selector: 'app-workspace-member-roles',
  imports: [ReactiveFormsModule, CustomCheckboxComponent, PageHeaderComponent, MatButtonModule, MatCardModule, MatDialogModule],
  templateUrl: './member-roles.component.html',
})
export class MemberRolesComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/members'];
  override form = new FormRecord<FormControl<boolean>>({});
  private readonly service = inject(MembersService);
  private readonly destroyRef = inject(DestroyRef);
  readonly matrix = signal<MemberRoleMatrix | null>(null);
  readonly caps = signal<MemberCapabilities | null>(null);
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
      return forkJoin({ matrix: this.service.roleMatrix(params.get('memberId') ?? ''),
        caps: this.service.capabilities() }).pipe(catchError(() => {
        this.error.set('دریافت نقش‌های عضو یا تأیید مجوز ناموفق بود.');
        return EMPTY;
      }), finalize(() => this.loading.set(false)));
    }), takeUntilDestroyed(this.destroyRef)).subscribe(({ matrix, caps }) => {
      this.matrix.set(matrix);
      this.caps.set(caps);
      matrix.roles.forEach((role, index) => this.form.addControl(this.controlKey(index),
        new FormControl({ value: role.assigned, disabled: !this.canEdit() || (!role.isActive && !role.assigned) },
          { nonNullable: true })));
      this.form.markAsPristine();
    });
  }
  controlKey(index: number): string { return 'role' + index; }
  label(role: MemberRoleItem): string { return role.name + (role.isActive ? '' : ' — غیرفعال'); }
  canEdit(): boolean { return !this.blocked() && this.service.canEditRoles(this.matrix(), this.caps()); }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  submit(): void {
    const matrix = this.matrix();
    if (!matrix || !this.canEdit() || this.busy() || !this.form.dirty) return;
    const values = this.form.getRawValue();
    const ids = matrix.roles.filter((_, i) => values[this.controlKey(i)] === true).map(role => role.id);
    if (ids.length > 256) { this.error.set('حداکثر ۲۵۶ نقش مستقیم قابل انتخاب است.'); return; }
    const removed = matrix.roles.filter(item => item.assigned && !ids.includes(item.id)).length;
    const added = matrix.roles.filter(item => !item.assigned && ids.includes(item.id)).length;
    if (!added && !removed) { this.form.markAsPristine(); return; }
    this.busy.set(true);
    this.isSaving = true;
    this.error.set('');
    this.form.disable({ emitEvent: false });
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'تأیید نقش‌های عضو',
      message: ids.length === 0 ? 'تمام نقش‌های مستقیم عادی این عضو حذف خواهند شد. ادامه می‌دهید؟' :
        'نقش‌های افزوده: ' + added + '، نقش‌های حذف‌شده: ' + removed + '. تغییرات اعمال شوند؟',
      acceptLabel: 'تأیید و ذخیره', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true), switchMap(() => this.canEdit() ?
      this.service.replaceRoles(matrix, ids) : EMPTY), takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        this.isSaving = false;
        if (this.canEdit()) matrix.roles.forEach((role, index) => {
          if (role.isActive || role.assigned) this.form.controls[this.controlKey(index)]?.enable({ emitEvent: false });
        });
      })).subscribe({
        next: result => {
          if (!result || typeof result.version !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(result.version)) {
            this.blocked.set(true);
            this.error.set('نتیجه ذخیره‌سازی تأیید نشد؛ عضو را دوباره از فهرست باز کنید.');
            return;
          }
          this.form.markAsPristine();
          this.busy.set(false);
          this.isSaving = false;
          this.back();
        },
        error: err => {
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'نقش‌ها یا نسخه عضو تغییر کرده‌اند؛ عضو را دوباره باز کنید.' :
            err.status === 401 || err.status === 403 ? 'مجوز تغییر نقش‌ها تأیید نشد.' :
            'ذخیره‌سازی تأیید نشد؛ پیش از تلاش مجدد عضو را دوباره بررسی کنید.');
        },
      });
  }
}
