import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, Observable, finalize, switchMap } from 'rxjs';
import { CustomInputComponent, CustomSelectComponent, ConfirmDialogComponent } from '../../../shared/components/form-components';
import { GridColumn, GridComponent, PagedList } from '../../../shared/components/grid-components';
import { CouponInput, CouponRow, PaymentCodeRow, PlanCatalogBillingService, validCoupon, validPayment } from './plan-catalog-billing.service';

const now = () => new Date().toISOString();
const tomorrow = () => new Date(Date.now() + 86400000).toISOString();
const titleControl = () => new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] });
const startControl = () => new FormControl(now(), { nonNullable: true, validators: Validators.required });
const endControl = () => new FormControl(tomorrow(), { nonNullable: true, validators: Validators.required });
const positiveControl = (value: number) => new FormControl(value, { nonNullable: true, validators: [Validators.required, Validators.min(1)] });
@Component({
  selector: 'app-plan-catalog-billing',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, CustomSelectComponent, GridComponent],
  template: `
    @if (loading()) { <p role="status">در حال دریافت اطلاعات کدها...</p> }
    @if (error()) { <p role="alert">{{ error() }}</p>
      <button mat-button [disabled]="busy() || loading() || !!secret()" (click)="load()">بروزرسانی کدها</button>
    }
    @if (notice()) { <p role="status">{{ notice() }}</p> }
    @if (secret(); as code) {
      <mat-card class="mb-25 p-3">
        <h5>کد صادر شد</h5>
        <p>کد را اکنون در محل امن ثبت کنید؛ پس از بستن این بخش دوباره نمایش داده نمی‌شود.</p>
        <p dir="ltr"><strong>{{ code }}</strong></p>
        <button mat-flat-button (click)="dismiss()">کد را ثبت کردم</button>
      </mat-card>
    }
    @if (canCoupons() && !secret()) {
      <mat-card class="mb-25 p-3">
        <h5>کد تخفیف</h5>
        <form [formGroup]="couponForm" (ngSubmit)="issueCoupon()">
          <div class="row">
            <div class="col-md-4"><app-custom-input controlName="title" label="عنوان" /></div>
            <div class="col-md-4"><app-custom-select controlName="kind" label="نوع تخفیف" [options]="kinds" /></div>
            <div class="col-md-4"><app-custom-input controlName="value" type="number" label="مقدار (درصد یا ریال)" /></div>
            <div class="col-md-6"><app-custom-input controlName="startsAtUtc" label="شروع اعتبار (UTC)" /></div>
            <div class="col-md-6"><app-custom-input controlName="endsAtUtc" label="پایان اعتبار (UTC)" /></div>
            <div class="col-md-4"><app-custom-input controlName="maxUses" type="number" label="سقف کل مصرف" /></div>
            <div class="col-md-4"><app-custom-input controlName="maxUsesPerTenant" type="number" label="سقف مصرف هر مستأجر" /></div>
            @if (planOptions().length) {
              <div class="col-md-4"><app-custom-select controlName="planVersionId" label="آخرین نسخه منتشرشده پلن (اختیاری)"
                [options]="planOptions()" [showNeutralOption]="true" neutralOptionLabel="همه پلن‌ها" /></div>
            }
          </div>
          <p>زمان UTC به قالب نمونه پیش‌فرض وارد شود. تخفیف درصدی تا ۱۰۰٪ و مبلغ ثابت به ریال است.</p>
          @if (!couponValid()) { <p>عنوان، مقدار، تاریخ‌های معتبر و سقف‌های مصرف را تکمیل کنید.</p> }
          <button mat-flat-button type="submit" [disabled]="busy() || loading() || !couponValid()">صدور کد تخفیف</button>
        </form>
      </mat-card>
      <app-grid title="کدهای تخفیف" [columns]="couponColumns" [data]="couponRows()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.isActive) {
            <button mat-button [disabled]="busy() || loading()" (click)="disableCoupon(row)">غیرفعال‌سازی</button>
          }
        </ng-template>
      </app-grid>
    }
    @if (canPayment() && !secret()) {
      <mat-card class="mb-25 p-3">
        <h5>کد پرداخت</h5>
        <form [formGroup]="paymentForm" (ngSubmit)="issuePayment()">
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="title" label="عنوان" /></div>
            <div class="col-md-6"><app-custom-input controlName="amount" type="number" label="مبلغ ثابت (ریال)" /></div>
            <div class="col-md-6"><app-custom-input controlName="startsAtUtc" label="شروع اعتبار (UTC)" /></div>
            <div class="col-md-6"><app-custom-input controlName="endsAtUtc" label="پایان اعتبار (UTC)" /></div>
          </div>
          <p>کد پرداخت یک‌بار مصرف است و تنها برای سفارش با مبلغ نهایی برابر با ارزش کد معتبر است.</p>
          @if (!paymentValid()) { <p>عنوان، مبلغ صحیح مثبت و تاریخ‌های معتبر لازم است.</p> }
          <button mat-flat-button type="submit" [disabled]="busy() || loading() || !paymentValid()">صدور کد پرداخت</button>
        </form>
      </mat-card>
      <app-grid title="کدهای پرداخت" [columns]="paymentColumns" [data]="paymentRows()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.isActive && !row.redeemedOrderId) {
            <button mat-button [disabled]="busy() || loading()" (click)="disablePayment(row)">غیرفعال‌سازی</button>
          }
        </ng-template>
      </app-grid>
    }
  `,
})
export class PlanCatalogBillingComponent {
  private readonly service = inject(PlanCatalogBillingService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly planOptions = input<{ id: string; name: string }[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly secret = signal('');
  readonly canCoupons = signal(false);
  readonly canPayment = signal(false);
  private readonly coupons = signal<CouponRow[]>([]);
  private readonly payments = signal<PaymentCodeRow[]>([]);
  readonly kinds = [{ id: 'Percentage', name: 'درصدی' }, { id: 'FixedIRR', name: 'مبلغ ثابت' }];
  readonly couponForm = new FormGroup({
    title: titleControl(), kind: new FormControl<CouponInput['kind']>('Percentage', { nonNullable: true }),
    value: new FormControl(100, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] }), startsAtUtc: startControl(), endsAtUtc: endControl(),
    planVersionId: new FormControl<string | null>(null), maxUses: positiveControl(1), maxUsesPerTenant: positiveControl(1),
  });
  readonly paymentForm = new FormGroup({
    title: titleControl(), amount: positiveControl(1), startsAtUtc: startControl(), endsAtUtc: endControl(),
  });
  readonly couponColumns: GridColumn[] = [
    { key: 'title', label: 'عنوان' }, { key: 'valueLabel', label: 'تخفیف' },
    { key: 'planVersionId', label: 'نسخه پلن' }, { key: 'uses', label: 'مصرف / سقف کل' },
    { key: 'maxUsesPerTenant', label: 'سقف هر مستأجر' }, { key: 'startLabel', label: 'شروع' },
    { key: 'endLabel', label: 'پایان' }, { key: 'state', label: 'وضعیت' },
  ];
  readonly paymentColumns: GridColumn[] = [
    { key: 'title', label: 'عنوان' }, { key: 'valueLabel', label: 'مبلغ' },
    { key: 'startLabel', label: 'شروع' }, { key: 'endLabel', label: 'پایان' },
    { key: 'state', label: 'وضعیت' }, { key: 'redeemedOrderId', label: 'سفارش مصرف‌کننده' },
  ];
  readonly couponRows = computed(() => this.page(this.coupons().map(x => ({ ...x,
    valueLabel: this.money(x.value) + (x.kind === 'Percentage' ? '٪' : ' ریال'),
    uses: this.money(x.settledUses) + ' / ' + this.money(x.maxUses),
    state: this.state(x), startLabel: this.date(x.startsAtUtc), endLabel: this.date(x.endsAtUtc) }))));
  readonly paymentRows = computed(() => this.page(this.payments().map(x => ({ ...x,
    valueLabel: this.money(x.amount) + ' ریال', state: x.redeemedOrderId ? 'مصرف‌شده' : this.state(x),
    startLabel: this.date(x.startsAtUtc), endLabel: this.date(x.endsAtUtc) }))));
  constructor() {
    this.destroyRef.onDestroy(() => this.secret.set(''));
    this.load();
  }
  load() {
    if (this.busy() || this.loading() || this.secret()) return;
    this.loading.set(true); this.error.set(''); this.canCoupons.set(false); this.canPayment.set(false);
    this.coupons.set([]); this.payments.set([]);
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: result => {
        this.canCoupons.set(result.canCoupons); this.canPayment.set(result.canPayment);
        this.coupons.set(result.coupons); this.payments.set(result.payments);
      },
      error: () => this.error.set('دریافت کدها ناموفق بود. دسترسی و اتصال را بررسی کنید.'),
    });
  }
  couponValid() {
    const value = this.couponForm.getRawValue();
    return this.couponForm.valid && validCoupon(value) &&
      (value.planVersionId === null || this.planOptions().some(x => x.id === value.planVersionId));
  }
  paymentValid() { return this.paymentForm.valid && validPayment(this.paymentForm.getRawValue()); }
  issueCoupon() {
    if (!this.canCoupons() || !this.couponValid()) return;
    const value = this.couponForm.getRawValue();
    this.confirm('صدور کد تخفیف', 'صدور کد با عنوان «' + value.title + '» و مقدار ' + this.money(value.value) +
      (value.kind === 'Percentage' ? '٪' : ' ریال') + ' تأیید شود؟', () => this.service.issueCoupon(value), code => {
      this.couponForm.reset({ startsAtUtc: now(), endsAtUtc: tomorrow() }); this.secret.set(code);
    });
  }
  issuePayment() {
    if (!this.canPayment() || !this.paymentValid()) return;
    const value = this.paymentForm.getRawValue();
    this.confirm('صدور کد پرداخت', 'صدور کد یک‌بار مصرف به مبلغ ' + this.money(value.amount) + ' ریال تأیید شود؟',
      () => this.service.issuePayment(value), code => {
        this.paymentForm.reset({ startsAtUtc: now(), endsAtUtc: tomorrow() }); this.secret.set(code);
      });
  }
  disableCoupon(row: CouponRow) {
    if (!this.canCoupons() || !this.coupons().some(x => x.id === row.id && x.isActive)) return;
    this.confirm('غیرفعال‌سازی تخفیف', 'استفاده بعدی از کد «' + row.title + '» متوقف شود؟',
      () => this.service.disableCoupon(row.id), () => this.notice.set('کد غیرفعال شد.'));
  }
  disablePayment(row: PaymentCodeRow) {
    if (!this.canPayment() || !this.payments().some(x => x.id === row.id && x.isActive && !x.redeemedOrderId)) return;
    this.confirm('غیرفعال‌سازی کد پرداخت', 'کد پرداخت «' + row.title + '» غیرفعال شود؟',
      () => this.service.disablePayment(row.id), () => this.notice.set('کد غیرفعال شد.'));
  }
  dismiss() { this.secret.set(''); this.load(); }
  private confirm<T>(title: string, message: string, run: () => Observable<T>, success: (value: T) => void) {
    if (this.busy() || this.loading() || this.secret()) return;
    this.busy.set(true); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: { title, message, acceptLabel: 'تأیید' } }).afterClosed().pipe(
      switchMap(ok => { if (ok !== true) return EMPTY; attempted = true; return run(); }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        if (attempted && !this.secret() && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: success,
      error: () => this.notice.set('نتیجه عملیات تأیید نشد. فهرست را بررسی کنید؛ صدور را بدون بررسی وضعیت تکرار نکنید.'),
    });
  }
  private page(data: unknown[]): PagedList { return { data, pageNumber: 1, totalPages: 1, totalCount: data.length }; }
  private money(value: number) { return new Intl.NumberFormat('fa-IR').format(value); }
  private date(value: string) { return new Date(value).toLocaleString('fa-IR-u-ca-persian'); }
  private state(x: { isActive: boolean; startsAtUtc: string; endsAtUtc: string }) {
    return !x.isActive ? 'غیرفعال' : Date.parse(x.endsAtUtc) <= Date.now() ? 'منقضی' :
      Date.parse(x.startsAtUtc) > Date.now() ? 'در انتظار شروع' : 'فعال';
  }
}
