import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, Observable, finalize, switchMap } from 'rxjs';
import { JalaliDateTimeComponent, CustomInputComponent, CustomSelectComponent, ConfirmDialogComponent } from '../../../shared/components/form-components';
import { GridColumn, GridComponent, PagedList } from '../../../shared/components/grid-components';
import { CouponInput, CouponRow, PaymentCodeRow, PlanCatalogBillingService, validCoupon, validPayment } from './plan-catalog-billing.service';

const now = () => new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
const tomorrow = () => new Date(Date.parse(now()) + 86400000).toISOString();
const titleControl = () => new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] });
const startControl = () => new FormControl(now(), { nonNullable: true, validators: Validators.required });
const endControl = () => new FormControl(tomorrow(), { nonNullable: true, validators: Validators.required });
const positiveControl = (value: number) => new FormControl(value, { nonNullable: true, validators: [Validators.required, Validators.min(1)] });
type CodeKind = 'coupon' | 'payment';
type BillingAction = 'issueCoupon' | 'issuePayment' | `disableCoupon:${string}` | `disablePayment:${string}`;

@Component({
  selector: 'app-plan-catalog-billing',
  imports: [JalaliDateTimeComponent, LoadingButtonComponent, SkeletonComponent, ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, CustomSelectComponent, GridComponent],
  template: `
    @if (loading()) {
      <p role="status">در حال دریافت اطلاعات کدها…</p>
      <app-skeleton kind="rows" />
    }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (!loading() && !secret()) {
      <div class="action-toolbar mb-3">
        @if (canCoupons()) {
          <button mat-stroked-button type="button" class="code-kind" [class.current]="kind() === 'coupon'"
            [attr.aria-current]="kind() === 'coupon' ? 'page' : null" [disabled]="busy()"
            (click)="selectKind('coupon')">کد تخفیف</button>
        }
        @if (canPayment()) {
          <button mat-stroked-button type="button" class="code-kind" [class.current]="kind() === 'payment'"
            [attr.aria-current]="kind() === 'payment' ? 'page' : null" [disabled]="busy()"
            (click)="selectKind('payment')">کد پرداخت</button>
        }
        <app-loading-button label="به‌روزرسانی کدها" variant="outlined" icon="refresh" [loading]="loading()"
          [disabled]="busy()" (action)="load()" />
      </div>
      @if (!error() && !canCoupons() && !canPayment()) {
        <p role="status">دسترسی مدیریت کدهای تخفیف یا پرداخت ندارید.</p>
      }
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
    @if (kind() === 'coupon' && canCoupons() && !secret()) {
      <mat-card class="mb-25 p-3">
        <h5>صدور کد تخفیف</h5>
        <p>کد تخفیف مبلغ سفارش را کاهش می‌دهد؛ به‌تنهایی پرداخت محسوب نمی‌شود.</p>
        <form [formGroup]="couponForm" (ngSubmit)="issueCoupon()">
          <div class="row">
            <div class="col-md-4"><app-custom-input controlName="title" label="عنوان" /></div>
            <div class="col-md-4"><app-custom-select controlName="kind" label="نوع تخفیف" [options]="kinds" /></div>
            <div class="col-md-4"><app-custom-input controlName="value" type="number" label="مقدار (درصد یا ریال)" /></div>
            <div class="col-md-6"><app-jalali-date-time formControlName="startsAtUtc" label="شروع اعتبار" /></div>
            <div class="col-md-6"><app-jalali-date-time formControlName="endsAtUtc" label="پایان اعتبار" /></div>
            <div class="col-md-4"><app-custom-input controlName="maxUses" type="number" label="سقف کل مصرف" /></div>
            <div class="col-md-4"><app-custom-input controlName="maxUsesPerTenant" type="number" label="سقف مصرف هر مستأجر" /></div>
            @if (planOptions().length) {
              <div class="col-md-4"><app-custom-select controlName="planVersionId" label="آخرین نسخه منتشرشده پلن (اختیاری)"
                [options]="planOptions()" [showNeutralOption]="true" neutralOptionLabel="همه پلن‌ها" /></div>
            }
          </div>
          <p>تخفیف درصدی تا ۱۰۰٪ و مبلغ ثابت به ریال است.</p>
          @if (windowError(couponForm.getRawValue()); as message) {
            <p role="alert">{{ message }}</p>
          } @else {
            <p aria-live="polite">مدت اعتبار: {{ durationLabel(couponForm.getRawValue()) }}</p>
            @if (!couponValid()) { <p>عنوان، مقدار، تاریخ‌های معتبر و سقف‌های مصرف را تکمیل کنید.</p> }
          }
          <div class="form-actions">
            <app-loading-button type="submit" label="صدور کد تخفیف" loadingLabel="در حال صدور…"
              [loading]="action() === 'issueCoupon'" [disabled]="busy() || loading() || !couponValid()" />
          </div>
        </form>
      </mat-card>
      <app-grid title="کدهای تخفیف" [columns]="couponColumns" [data]="couponRows()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.isActive) {
            <app-loading-button variant="text" label="غیرفعال‌سازی" loadingLabel="در حال غیرفعال‌سازی…"
              [loading]="action() === 'disableCoupon:' + row.id" [disabled]="busy() || loading()" (action)="disableCoupon(row)" />
          }
        </ng-template>
      </app-grid>
    }
    @if (kind() === 'payment' && canPayment() && !secret()) {
      <mat-card class="mb-25 p-3">
        <h5>صدور کد پرداخت</h5>
        <form [formGroup]="paymentForm" (ngSubmit)="issuePayment()">
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="title" label="عنوان" /></div>
            <div class="col-md-6"><app-custom-input controlName="amount" type="number" label="مبلغ ثابت (ریال)" /></div>
            <div class="col-md-6"><app-jalali-date-time formControlName="startsAtUtc" label="شروع اعتبار" /></div>
            <div class="col-md-6"><app-jalali-date-time formControlName="endsAtUtc" label="پایان اعتبار" /></div>
          </div>
          <p>کد پرداخت یک‌بار مصرف است و تنها برای سفارش با مبلغ نهایی برابر با ارزش کد معتبر است.</p>
          @if (windowError(paymentForm.getRawValue()); as message) {
            <p role="alert">{{ message }}</p>
          } @else {
            <p aria-live="polite">مدت اعتبار: {{ durationLabel(paymentForm.getRawValue()) }}</p>
            @if (!paymentValid()) { <p>عنوان، مبلغ صحیح مثبت و تاریخ‌های معتبر لازم است.</p> }
          }
          <div class="form-actions">
            <app-loading-button type="submit" label="صدور کد پرداخت" loadingLabel="در حال صدور…"
              [loading]="action() === 'issuePayment'" [disabled]="busy() || loading() || !paymentValid()" />
          </div>
        </form>
      </mat-card>
      <app-grid title="کدهای پرداخت" [columns]="paymentColumns" [data]="paymentRows()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.isActive && !row.redeemedOrderId) {
            <app-loading-button variant="text" label="غیرفعال‌سازی" loadingLabel="در حال غیرفعال‌سازی…"
              [loading]="action() === 'disablePayment:' + row.id" [disabled]="busy() || loading()" (action)="disablePayment(row)" />
          }
        </ng-template>
      </app-grid>
    }
  `,
  styles: `
    .code-kind.current { color: var(--headingColor); border-color: var(--primaryColor); background: var(--surfaceColor); font-weight: 600; }
  `,
})
export class PlanCatalogBillingComponent {
  durationLabel(value: { startsAtUtc: string; endsAtUtc: string }): string {
    const elapsed = Date.parse(value.endsAtUtc) - Date.parse(value.startsAtUtc);
    if (!Number.isFinite(elapsed) || elapsed <= 0) return '';
    const minutes = Math.floor(elapsed / 60000);
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return [
      hours ? hours.toLocaleString('fa-IR') + ' ساعت' : '',
      remainder ? remainder.toLocaleString('fa-IR') + ' دقیقه' : '',
    ].filter(Boolean).join(' و ');
  }
  windowError(value: { startsAtUtc: string; endsAtUtc: string }): string {
    const start = Date.parse(value.startsAtUtc), end = Date.parse(value.endsAtUtc);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 'تاریخ و ساعت شروع و پایان را انتخاب کنید.';
    if (end <= start) return 'پایان اعتبار باید بعد از شروع باشد.';
    return end <= Date.now() ? 'پایان اعتبار باید در آینده باشد.' : '';
  }
  private readonly service = inject(PlanCatalogBillingService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly planOptions = input<{ id: string; name: string }[]>([]);
  readonly loading = signal(false);
  readonly action = signal<BillingAction | 'confirming' | null>(null);
  readonly busy = computed(() => this.action() !== null);
  readonly error = signal('');
  readonly notice = signal('');
  readonly secret = signal('');
  readonly kind = signal<CodeKind>('coupon');
  selectKind(kind: CodeKind) {
    if (this.busy() || this.loading() || this.secret() ||
        (kind === 'coupon' ? !this.canCoupons() : !this.canPayment())) return;
    this.kind.set(kind);
  }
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
        if (this.kind() === 'coupon' && !result.canCoupons && result.canPayment) this.kind.set('payment');
        if (this.kind() === 'payment' && !result.canPayment && result.canCoupons) this.kind.set('coupon');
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
    this.confirm('issueCoupon', 'صدور کد تخفیف', 'صدور کد با عنوان «' + value.title + '» و مقدار ' + this.money(value.value) +
      (value.kind === 'Percentage' ? '٪' : ' ریال') + ' تأیید شود؟', () => this.service.issueCoupon(value), code => {
      this.couponForm.reset({ startsAtUtc: now(), endsAtUtc: tomorrow() }); this.secret.set(code);
    });
  }
  issuePayment() {
    if (!this.canPayment() || !this.paymentValid()) return;
    const value = this.paymentForm.getRawValue();
    this.confirm('issuePayment', 'صدور کد پرداخت', 'صدور کد یک‌بار مصرف به مبلغ ' + this.money(value.amount) + ' ریال تأیید شود؟',
      () => this.service.issuePayment(value), code => {
        this.paymentForm.reset({ startsAtUtc: now(), endsAtUtc: tomorrow() }); this.secret.set(code);
      });
  }
  disableCoupon(row: CouponRow) {
    if (!this.canCoupons() || !this.coupons().some(x => x.id === row.id && x.isActive)) return;
    this.confirm(`disableCoupon:${row.id}`, 'غیرفعال‌سازی تخفیف', 'استفاده بعدی از کد «' + row.title + '» متوقف شود؟',
      () => this.service.disableCoupon(row.id), () => this.notice.set('کد غیرفعال شد.'));
  }
  disablePayment(row: PaymentCodeRow) {
    if (!this.canPayment() || !this.payments().some(x => x.id === row.id && x.isActive && !x.redeemedOrderId)) return;
    this.confirm(`disablePayment:${row.id}`, 'غیرفعال‌سازی کد پرداخت', 'کد پرداخت «' + row.title + '» غیرفعال شود؟',
      () => this.service.disablePayment(row.id), () => this.notice.set('کد غیرفعال شد.'));
  }
  dismiss() { this.secret.set(''); this.load(); }
  private confirm<T>(action: BillingAction, title: string, message: string, run: () => Observable<T>, success: (value: T) => void) {
    if (this.busy() || this.loading() || this.secret()) return;
    this.action.set('confirming'); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: { title, message, acceptLabel: 'تأیید' } }).afterClosed().pipe(
      switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        this.action.set(action);
        return run();
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.action.set(null);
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
