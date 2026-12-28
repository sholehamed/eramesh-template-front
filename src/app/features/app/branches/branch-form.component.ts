import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { BranchesService, WorkspaceBranch, branchIdValid } from './branches.service';

const trimmed = (max: number, required = true): ValidatorFn => control => {
  const value = String(control.value ?? '').trim();
  return required && !value ? { required: true } : value.length > max ? { maxlength: true } : null;
};
@Component({
  selector: 'app-workspace-branch-form',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, PageHeaderComponent],
  templateUrl: './branch-form.component.html',
})
export class BranchFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/branches'];
  private readonly service = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);
  private branchId?: string;
  private expectedVersion?: string;
  readonly blocked = signal(false);
  readonly ready = signal(false);
  readonly error = signal('');
  readonly main = signal(false);
  override form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [trimmed(120)] }),
    city: new FormControl('', { nonNullable: true, validators: [trimmed(80)] }),
    address: new FormControl('', { nonNullable: true, validators: [trimmed(400)] }),
    phone: new FormControl('', { nonNullable: true, validators: [trimmed(20, false)] }),
  });
  readonly requiredErrors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است.' }];
  readonly optionalErrors = [{ type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است.' }];
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    this.route.paramMap.pipe(switchMap(params => {
      this.branchId = params.get('branchId') ?? undefined;
      this.ready.set(false);
      this.blocked.set(false);
      this.expectedVersion = undefined;
      this.error.set('');
      this.main.set(false);
      this.form.reset();
      if (!this.service.canManage()) return of({ error: 'مجوز مدیریت شعب تأیید نشد.', row: null });
      if (!this.branchId) return of({ error: '', row: null });
      const id = this.branchId;
      if (!branchIdValid(id)) return of({ error: 'شناسه شعبه معتبر نیست.', row: null });
      return this.service.detail(id).pipe(
        map(row => ({ error: '', row })),
        catchError(err => of({ error: err.status === 404 ? 'شعبه یافت نشد.' :
          err.status === 401 || err.status === 403 ? 'مجوز مدیریت شعب تأیید نشد.' :
          'دریافت اطلاعات شعبه ناموفق بود.', row: null })),
      );
    }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value: { error: string; row: WorkspaceBranch | null }) => {
        this.error.set(value.error);
        if (value.error) return;
        if (value.row) {
          this.expectedVersion = value.row.version ?? undefined;
          this.main.set(value.row.isMain);
          this.form.reset({ name: value.row.name, city: value.row.city, address: value.row.address, phone: value.row.phone ?? '' });
        }
        this.ready.set(true);
      },
      error: () => this.error.set('دریافت اطلاعات شعبه ناموفق بود.'),
    });
  }
  override canDeactivate() {
    return this.isSaving ? false : super.canDeactivate();
  }
  submit(): void {
    this.form.markAllAsTouched();
    if (!this.ready() || this.blocked() || this.isSaving || this.form.invalid || !this.service.canManage()) return;
    this.isSaving = true;
    const value = this.form.getRawValue();
    this.error.set('');
    this.form.disable({ emitEvent: false });
    this.service.save(value, this.branchId, this.expectedVersion).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.isSaving = false;
      this.form.enable({ emitEvent: false });
    })).subscribe({
      next: () => { this.form.markAsPristine(); this.isSaving = false; this.back(); },
      error: err => {
        if (err.status !== 400) this.blocked.set(true);
        this.error.set(err.status === 401 || err.status === 403 ? 'مجوز مدیریت شعب تأیید نشد.' :
          err.status === 404 ? 'شعبه یافت نشد.' : err.status === 400 ? 'اطلاعات یا اعتبار درخواست معتبر نیست.' :
          err.status === 409 ? 'تغییر همزمان رخ داده است؛ به فهرست برگردید و شعبه را دوباره باز کنید.' :
          'نتیجه ذخیره‌سازی مشخص نیست؛ پیش از تلاش مجدد فهرست شعب را بررسی کنید.');
      },
    });
  }
}
