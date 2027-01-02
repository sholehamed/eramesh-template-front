import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { catchError, EMPTY, finalize, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { CapabilityUsage, couponPattern, paymentCodePattern, OrderOffer, OrderHistoryPage, PlanOrder, SubscriptionSnapshot,
  UsageProjection, usageForSubscription, requestedOffer, subscriptionLabel, remainingDays, subscriptionDate, WorkspaceSubscriptionService } from './workspace-subscription.service';

@Component({
  selector: 'app-workspace-subscription',
  imports: [PageHeaderComponent, GridComponent, MatButtonModule, MatCardModule, MatDialogModule, MatProgressBarModule, ReactiveFormsModule, CustomInputComponent, RouterLink, LoadingButtonComponent],
  styleUrl: "./workspace-subscription.component.scss",
  template: `
    <app-page-header />
    @if (service.context() === scope && service.canRead() && subscription(); as current) {
      <mat-card class="mb-25 border-radius">
        <mat-card-header><mat-card-title>وضعیت فعلی اشتراک</mat-card-title></mat-card-header>
        <mat-card-content>
          <p role="status">{{ subscriptionLabel(current) }}</p>
          @if (current.planVersionId) {
            <p>پلن: {{ current.planTitle ?? 'نام پلن در دسترس نیست' }}</p>
          }
          @if (current.startsAtUtc && current.endsAtUtc) {
            <p>شروع اعتبار: {{ date(current.startsAtUtc) }}</p>
            <p>پایان اعتبار: {{ date(current.endsAtUtc) }}</p>
          }
          @if (current.status === 'Active' && current.endsAtUtc) {
            <p>مدت اعتبار باقی‌مانده: حدود {{ remainingDays(current.endsAtUtc) }} روز</p>
          }
          @if (current.reason === 'subscription_expired') {
            <p>اعتبار اشتراک به پایان رسیده است. برای شروع دوره جدید می‌توانید پلن سفارش دهید.</p>
          } @else if (current.reason === 'outside_subscription_period') {
            <p>اشتراک خارج از دوره اعتبار است. برای بررسی با پشتیبانی تماس بگیرید.</p>
          } @else if (current.status === 'Invalid' || current.status === 'Unavailable') {
            <p role="alert">اعتبار تجاری اشتراک قابل تأیید نیست. برای بررسی با پشتیبانی تماس بگیرید.</p>
          }
        </mat-card-content>
      </mat-card>
    }
    @if (service.context() === scope && service.canRead() && subscription(); as current) {
      @if (current.status === 'Active') {
        <mat-card class="mb-25 border-radius">
          <mat-card-header><mat-card-title>امکانات پلن</mat-card-title></mat-card-header>
          <mat-card-content>
            <p>ماژول‌های مشمول اشتراک</p>
            <ul>
              @for (module of current.moduleCodes; track module) {
                <li class="text-break"><bdi>{{ module }}</bdi></li>
              } @empty { <li>این اشتراک پایه است و ماژول تجاری ندارد.</li> }
            </ul>
            @if (current.features.length) {
              <div class="row">
                @for (feature of current.features; track feature.code) {
                  <div class="col-md-6 col-lg-4 mb-15">
                    <div class="text-break"><bdi>{{ feature.code }}</bdi></div>
                    @if (feature.enabled !== null) {
                      <strong>{{ feature.enabled ? 'فعال در پلن' : 'غیرفعال در پلن' }}</strong>
                    } @else {
                      <span>حالت‌های مجاز: <bdi>{{ feature.modes.join('، ') }}</bdi></span>
                    }
                  </div>
                }
              </div>
            }
          </mat-card-content>
        </mat-card>

        <mat-card class="mb-25 border-radius">
          <mat-card-header><mat-card-title>سهمیه‌ها و مصرف</mat-card-title></mat-card-header>
          <mat-card-content>
            @if (usage(); as projection) {
              @if (!projection.items.length) {
                <p>برای این پلن سهمیه عددی تعریف نشده است.</p>
              } @else {
                <div class="row">
                  @for (item of projection.items; track item.code) {
                    <div class="col-md-6 col-lg-4">
                      <mat-card class="mb-25 border-radius">
                        <mat-card-header><mat-card-title class="text-break"><bdi>{{ item.code }}</bdi></mat-card-title></mat-card-header>
                        <mat-card-content>
                          <p>{{ item.kind === 'CountLimit' ? 'سقف تعداد' : 'سهمیه دوره‌ای' }}</p>
                          <p>سقف: {{ item.state === 'InvalidAllowance' ? 'نامشخص' : item.isUnlimited ? 'نامحدود' : quotaNumber(item.limit) }}</p>
                          <p>مصرف‌شده: {{ quotaNumber(item.currentUsage) }}</p>
                          <p>باقی‌مانده: {{ item.isUnlimited && item.state === 'Measured' ? 'نامحدود' : quotaNumber(item.remaining) }}</p>
                          @if (quotaPercent(item); as percent) {
                            <mat-progress-bar mode="determinate" [value]="percent.value"
                              [attr.aria-label]="'نسبت مصرف ' + item.code" />
                            <p>{{ percent.label }} از سقف</p>
                          }
                          @if (item.overLimit) { <p role="alert">مصرف از سقف پلن بیشتر است.</p> }
                          @if (item.state !== 'Measured') { <p role="status">{{ quotaState(item) }}</p> }
                          @if (item.periodStartUtc && item.periodEndUtc) {
                            <p>دوره: {{ date(item.periodStartUtc) }} تا {{ date(item.periodEndUtc) }}</p>
                          }
                        </mat-card-content>
                      </mat-card>
                    </div>
                  }
                </div>
              }
            } @else {
              <p role="status">اطلاعات مصرف قابل تأیید نیست. برای دریافت وضعیت جدید، به‌روزرسانی کنید.</p>
            }
          </mat-card-content>
        </mat-card>
      }
    }
    <div class="checkout-feedback action-surface">
      <app-loading-button label="به‌روزرسانی وضعیت" variant="outlined" [loading]="loading()" [disabled]="busy() || historyLoading()" (action)="load()" />
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (notice()) { <p role="status">{{ notice() }}</p> }
    </div>
    @if (service.context() === scope && service.canRead() && subscription()?.status === 'Active' && !loading() && !blocked() && !error()) {
      @if (workspace.allows('TENANT.WEBSITE.MANAGE', 'ACTION', '/dashboard/business')) {
        <section class="checkout-panel publication-panel action-surface">
          <div><h2>وب‌سایت کسب‌وکار شما</h2><p>اشتراک فعال است. اطلاعات وب‌سایت خود را تکمیل و وضعیت انتشار را مدیریت کنید.</p></div>
          <a mat-flat-button routerLink="/dashboard/business/website">تکمیل و انتشار وب‌سایت</a>
        </section>
      }
    }
    @if (canOperate() && !loading() && !error() && !blocked()) {
      @if (pendingOrders().length === 1) {
        @if (pendingOrders()[0]; as order) {
          <section class="checkout-panel action-surface">
              <h2>تسویه و فعال‌سازی اشتراک</h2>
              <p>سفارش شما ایجاد شده است. برای تکمیل خرید، کد پرداخت را وارد کنید.</p>
              <dl class="checkout-amounts">
                <div><dt>مبلغ اولیه</dt><dd>{{ money(order.grossAmount) }} ریال</dd></div>
                <div><dt>تخفیف</dt><dd>{{ money(order.discountAmount) }} ریال</dd></div>
                <div class="checkout-total"><dt>مبلغ نهایی قابل پرداخت</dt><dd>{{ money(order.netAmount) }} ریال</dd></div>
              </dl>
              <p>کد پرداخت باید معادل مبلغ نهایی سفارش باشد. کد تخفیف در این مرحله قابل استفاده نیست.</p>
              <form class="checkout-code" [formGroup]="paymentForm" (ngSubmit)="pay(order)">
                <app-custom-input controlName="code" label="کد پرداخت" type="password" autocomplete="off"
                  [validationErrors]="paymentErrors" />
                <app-loading-button type="submit" label="پرداخت و فعال‌سازی" [loading]="busy()" [disabled]="paymentForm.invalid || historyLoading() || order.netAmount <= 0"/>
              </form>
              @if (canCancelRow(order.id)) {
                <button mat-button color="warn" type="button" [disabled]="busy() || historyLoading()"
                  (click)="cancelOrder(order.id)">لغو سفارش</button>
              }
          </section>
        }
      } @else if (pendingOrders().length > 1) {
        <p role="alert">بیش از یک سفارش در انتظار پرداخت وجود دارد. برای بررسی با پشتیبانی تماس بگیرید.</p>
      } @else {
        <section class="checkout-panel action-surface">
          <h2>{{ subscription()?.status === 'NotSubscribed' ? 'تکمیل خرید اشتراک' : 'پلن‌های قابل سفارش' }}</h2>
          <p>ابتدا سفارش ایجاد می‌شود؛ پس از تأیید تخفیف، مبلغ نهایی را با کد پرداخت تسویه کنید.</p>
          @if (signupOffer(); as selected) {
            <div class="selected-offer">
              <div><span class="offer-label">انتخاب شما هنگام ثبت‌نام</span><h3>{{ selected.title }}</h3><p>{{ cycleLabel(selected.cycle) }}</p></div>
              <strong>{{ money(selected.amount) }} ریال</strong>
            </div>
          } @else if (subscription()?.status === 'NotSubscribed' && subscription()?.requestedPlanKey) {
            <p role="status">پلن یا دوره انتخاب‌شده هنگام ثبت‌نام دیگر قابل سفارش نیست. یک گزینه موجود انتخاب کنید.</p>
          }
          @if (!offers().length) { <p>در حال حاضر طرح قابل خرید منتشر نشده است.</p> }
          @if (offers().length) {
            <form class="checkout-code" [formGroup]="couponForm">
              <app-custom-input controlName="code" label="کد تخفیف (اختیاری)" type="password" autocomplete="off" [validationErrors]="couponErrors" />
              @if (signupOffer(); as selected) {
                <app-loading-button label="ایجاد سفارش و ادامه پرداخت" [loading]="busy()" [disabled]="historyLoading() || couponForm.invalid" (action)="create(selected)"/>
              }
            </form>
            <p class="checkout-hint">تخفیف ۱۰۰٪ در صورت تأیید سرور می‌تواند بدون پرداخت اشتراک را فعال کند.</p>
          }
          @if (signupOffer() && orderedOffers().length > 1) { <h3>سایر گزینه‌ها</h3> }
          <div class="checkout-offers">
            @for (offer of orderedOffers(); track offer.versionId + offer.cycle) {
              @if (offer !== signupOffer()) {
                <article class="checkout-offer"><h3>{{ offer.title }}</h3><p>{{ cycleLabel(offer.cycle) }}</p><strong>{{ money(offer.amount) }} ریال</strong>
                  <app-loading-button variant="outlined" label="ایجاد سفارش" [loading]="busy()" [disabled]="historyLoading() || couponForm.invalid" (action)="create(offer)"/>
                </article>
              }
            }
          </div>
        </section>
      }
    }
    <mat-card class="mb-25 border-radius">
      <mat-card-header><mat-card-title>تاریخچه سفارش‌ها و پرداخت‌ها</mat-card-title></mat-card-header>
      <mat-card-content>
        @if (historyLoading()) { <p role="status">در حال دریافت تاریخچه...</p> }
        @if (historyError()) { <p role="alert">{{ historyError() }}</p> }
        @if (historyPage() && service.context() === scope && service.canRead()) {
          @if (!historyPage()!.totalCount) { <p>هنوز سفارشی ثبت نشده است.</p> }
          <app-grid [columns]="columns" [data]="rows()" [autoLoad]="false"
            [attr.inert]="historyLoading() || busy() ? '' : null"
            [pageSize]="historyPageSize()" [enablePagination]="true" [enableSearch]="false" [enableAddButton]="false"
            (queryChange)="loadHistory($event)" [enableActions]="service.canCancel()">
            <ng-template #actionTemplate let-row>
              @if (row.status === 'Pending' && canCancelRow(row.id)) {
                <button mat-button color="warn" type="button" [disabled]="loading() || busy() || historyLoading() || blocked() || !!error()"
                  (click)="cancelOrder(row.id)">لغو سفارش</button>
              }
            </ng-template>
          </app-grid>
        }
      </mat-card-content>
    </mat-card>
  `
})
export class WorkspaceSubscriptionComponent implements OnInit {
  readonly service = inject(WorkspaceSubscriptionService);
  readonly workspace = inject(TenantWorkspaceService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  protected scope: string | null = null;
  readonly subscription = signal<SubscriptionSnapshot | null>(null);
  readonly usage = signal<UsageProjection | null>(null);
  readonly orders = signal<PlanOrder[]>([]);
  readonly historyPage = signal<OrderHistoryPage | null>(null);
  readonly historyPageSize = signal(10);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly offers = signal<OrderOffer[]>([]);
  readonly signupOffer = computed(() => requestedOffer(this.subscription(), this.offers()));
  readonly orderedOffers = computed(() => {
    const selected = this.signupOffer();
    return selected ? [selected, ...this.offers().filter(x => x !== selected)] : this.offers();
  });
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly isPending = (row: PlanOrder) => row.status === 'Pending';
  readonly pendingOrders = computed(() => this.orders().filter(this.isPending));
  readonly couponForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.pattern(couponPattern)] }),
  });
  readonly paymentForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(paymentCodePattern)] }),
  });
  readonly couponErrors = [{ type: 'pattern', message: 'کد تخفیف باید ۲۴ نویسه هگزادسیمال باشد.' }];
  readonly paymentErrors = [
    { type: 'required', message: 'وارد کردن کد پرداخت الزامی است.' },
    { type: 'pattern', message: 'قالب کد پرداخت معتبر نیست.' },
  ];
  constructor() {
    this.destroyRef.onDestroy(() => this.clearCodes());
    effect(() => {
      const current = this.service.context();
      if (this.scope && (current !== this.scope || !this.service.canRead())) {
        this.clearCodes();
        this.orders.set([]); this.historyPage.set(null); this.offers.set([]); this.subscription.set(null); this.usage.set(null); this.blocked.set(true);
        this.notice.set(''); this.error.set('فضای کاری تغییر کرده است. اطلاعات را به‌روزرسانی کنید.');
      }
    });
  }
  canOperate(): boolean {
    const current = this.subscription();
    return !!this.scope && this.service.context() === this.scope && this.service.canOrder() &&
      !!current && (['NotSubscribed', 'Pending'].includes(current.status) ||
        (current.status === 'Inactive' && current.reason === 'subscription_expired'));
  }
  readonly subscriptionLabel = subscriptionLabel;
  readonly remainingDays = remainingDays;
  quotaNumber(value: string | null): string {
    return value === null ? 'نامشخص' : new Intl.NumberFormat('fa-IR').format(BigInt(value));
  }
  quotaPercent(item: CapabilityUsage): { value: number; label: string } | null {
    if (item.state !== 'Measured' || item.isUnlimited || item.limit === null ||
        item.currentUsage === null || item.limit === '0') return null;
    const percent = BigInt(item.currentUsage) * 100n / BigInt(item.limit);
    return { value: Number(percent > 100n ? 100n : percent),
      label: new Intl.NumberFormat('fa-IR').format(percent) + '٪' };
  }
  quotaState(item: CapabilityUsage): string {
    return ({
      Measured: 'اندازه‌گیری‌شده',
      DomainCountUnavailable: 'شمارش واقعی هنوز در دسترس نیست.',
      InvalidAllowance: 'تعریف سهمیه نامعتبر است.',
      PeriodNotConfigured: 'دوره سهمیه تعریف نشده است.',
      PeriodUnavailable: 'دوره سهمیه در دسترس نیست.',
      PeriodConflict: 'مصرف ثبت‌شده با دوره فعلی منطبق نیست.',
    })[item.state];
  }
  readonly date = subscriptionDate;
  private clearCodes(): void { this.couponForm.reset(); this.paymentForm.reset(); }
  readonly columns: GridColumn[] = [
    { key: 'id', label: 'شناسه سفارش', type: 'text' },
    { key: 'title', label: 'پلن', type: 'text' },
    { key: 'cycle', label: 'دوره', type: 'text' },
    { key: 'gross', label: 'مبلغ اولیه (ریال)', type: 'text' },
    { key: 'discount', label: 'تخفیف (ریال)', type: 'text' },
    { key: 'amount', label: 'مبلغ نهایی (ریال)', type: 'text' },
    { key: 'state', label: 'وضعیت سفارش', type: 'text' },
    { key: 'date', label: 'تاریخ ثبت', type: 'text' },
    { key: 'method', label: 'روش تسویه', type: 'text' },
    { key: 'settled', label: 'تاریخ تسویه', type: 'text' },
  ];
  readonly rows = computed<PagedList>(() => ({
    pageNumber: this.historyPage()?.pageNumber ?? 1, totalPages: this.historyPage()?.totalPages ?? 0,
    totalCount: this.historyPage()?.totalCount ?? 0,
    data: (this.historyPage()?.data ?? []).map(row => ({ id: row.id, status: row.status,
      title: row.planTitle,
      cycle: this.cycleLabel(row.billingCycle), gross: this.money(row.grossAmount),
      discount: this.money(row.discountAmount), amount: this.money(row.netAmount),
      state: ({ Pending: 'در انتظار پرداخت', Settled: 'تسویه‌شده', Cancelled: 'لغوشده', Refunded: 'بازپرداخت‌شده' })[row.status],
      date: this.date(row.quotedAtUtc), method: this.settlementLabel(row.settlementKind),
      settled: row.settledAtUtc ? this.date(row.settledAtUtc) : '—' })),
  }));
  settlementLabel(kind: string | null): string {
    switch (kind) {
      case null: return '—';
      case 'PaymentCode': return 'کد پرداخت';
      case 'ExternalManual': return 'پرداخت تأییدشده دستی';
      case 'ZeroTotalCoupon': return 'تخفیف کامل';
      default: return 'نامشخص';
    }
  }
  canCancelRow(id: string): boolean {
    return this.service.context() === this.scope && this.service.canCancel() &&
      this.pendingOrders().some(row => row.id === id && row.netAmount > 0);
  }
  cycleLabel(cycle: string): string { return cycle === 'monthly' ? 'ماهانه' : 'سالانه'; }
  money(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }
  ngOnInit(): void { this.load(); }
  load(): void {
    if (this.loading() || this.busy() || this.historyLoading()) return;
    this.historyError.set('');
    this.clearCodes();
    this.orders.set([]); this.historyPage.set(null); this.offers.set([]); this.subscription.set(null); this.usage.set(null); this.error.set('');
    const scope = this.scope = this.service.context();
    if (!scope || !this.service.canRead()) { this.error.set('دسترسی به سفارش‌ها تأیید نشد.'); return; }
    this.loading.set(true);
    forkJoin({ orders: this.service.orders(scope), offers: this.service.offers(scope),
      history: this.service.history(scope, 1, this.historyPageSize()),
      license: this.service.currentSubscription(scope).pipe(switchMap(current =>
        current.status === 'Active'
          ? this.service.usage(scope).pipe(
              map(projection => ({ current, usage: usageForSubscription(current, projection) })),
              catchError(err => err.status === 401 || err.status === 403 ? throwError(() => err) :
                of({ current, usage: null })))
          : of({ current, usage: null }))) })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          if (this.service.context() !== scope || !this.service.canRead()) {
            this.error.set('دسترسی فضای کاری تغییر کرده است.'); return;
          }
          this.orders.set(result.orders); this.offers.set(result.offers); this.historyPage.set(result.history);
          this.subscription.set(result.license.current); this.usage.set(result.license.usage); this.blocked.set(false);
        },
        error: err => this.error.set(err.status === 401 || err.status === 403 ?
          'دسترسی به سفارش‌ها تأیید نشد.' : 'دریافت سفارش‌ها یا پلن‌ها ناموفق بود. دوباره به‌روزرسانی کنید.'),
      });
  }
  loadHistory(query: GridQuery): void {
    const scope = this.scope;
    if (!scope || scope !== this.service.context() || !this.service.canRead() ||
        this.historyLoading() || this.loading() || this.busy()) return;
    this.historyLoading.set(true); this.historyError.set('');
    this.service.history(scope, query.pageNumber, query.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.historyLoading.set(false)))
      .subscribe({
        next: page => {
          if (scope !== this.service.context() || !this.service.canRead()) return;
          this.historyPageSize.set(query.pageSize); this.historyPage.set(page);
        },
        error: err => {
          this.historyPage.set(null);
          if (err.status === 401 || err.status === 403) {
            this.clearCodes(); this.orders.set([]); this.offers.set([]);
            this.subscription.set(null); this.usage.set(null); this.blocked.set(true);
            this.error.set('دسترسی به سفارش‌ها تأیید نشد.');
          } else this.historyError.set('دریافت تاریخچه ناموفق بود. دوباره به‌روزرسانی کنید.');
        },
      });
  }
  create(offer: OrderOffer): void {
    const scope = this.scope;
    if (!scope || !this.canOperate() ||
        this.busy() || this.loading() || this.historyLoading() || this.blocked() || this.error() || this.couponForm.invalid ||
        this.pendingOrders().length || !this.offers().includes(offer)) return;
    const coupon = this.couponForm.controls.code.value || undefined;
    this.couponForm.reset();
    this.busy.set(true); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: {
      title: 'ایجاد سفارش اشتراک',
      message: offer.title + ' — ' + this.cycleLabel(offer.cycle) + ' — ' + this.money(offer.amount) +
        ' ریال پیش از تخفیف. ' + (coupon ? 'کد تخفیف در سرور بررسی می‌شود؛ تخفیف کامل می‌تواند اشتراک را فعال کند.' :
          'این اقدام پرداخت یا فعال‌سازی نیست.'),
      acceptLabel: 'ایجاد سفارش', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(
      switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        return this.service.create(offer, scope, crypto.randomUUID(), coupon);
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        if (attempted && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: row => this.notice.set(row.status === 'Pending' ?
        'سفارش ثبت شد و در انتظار پرداخت است.' : row.status === 'Settled' && row.settlementKind === 'ZeroTotalCoupon' ?
          'سفارش با تخفیف کامل تسویه شد.' : 'وضعیت سفارش از سرور دریافت شد.'),
      error: err => {
        this.blocked.set(true);
        const reason = err?.error?.code;
        this.notice.set(reason === 'coupon_usage_exhausted' ? 'سقف استفاده از کد تخفیف تکمیل شده است.' :
          ['coupon_invalid', 'coupon_invalid_or_expired', 'coupon_zero_discount'].includes(reason) ?
            'کد تخفیف برای این سفارش معتبر نیست.' :
            'نتیجه ایجاد سفارش تأیید نشد. وضعیت سفارش‌ها را بررسی کنید.');
      },
    });
  }
  cancelOrder(orderId: string): void {
    const scope = this.scope;
    const order = this.orders().find(x => x.id === orderId);
    if (!scope || scope !== this.service.context() || !this.service.canCancel() || !order ||
        order.status !== 'Pending' || order.netAmount <= 0 || this.loading() || this.busy() || this.historyLoading() ||
        this.blocked() || this.error()) return;
    this.clearCodes();
    this.busy.set(true); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: {
      title: 'لغو سفارش پرداخت‌نشده',
      message: 'آیا از لغو این سفارش به مبلغ ' + this.money(order.netAmount) +
        ' ریال مطمئن هستید؟ این عملیات بازپرداخت نیست و سوابق سفارش باقی می‌ماند.',
      acceptLabel: 'لغو سفارش', cancelLabel: 'بازگشت',
    } }).afterClosed().pipe(
      switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        return this.service.cancel(order, scope);
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        if (attempted && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: () => this.notice.set('لغو سفارش از سرور تأیید شد.'),
      error: err => {
        this.blocked.set(true);
        this.notice.set(err?.error?.code === 'order_not_cancellable' ?
          'این سفارش دیگر قابل لغو نیست. وضعیت پرداخت را بررسی کنید.' :
          'نتیجه لغو تأیید نشد. وضعیت سفارش را دوباره بررسی کنید.');
      },
    });
  }
  pay(order: PlanOrder): void {
    const scope = this.scope;
    if (!scope || !this.canOperate() || this.busy() || this.loading() || this.historyLoading() || this.blocked() ||
        this.error() || this.paymentForm.invalid || order.netAmount <= 0 ||
        this.pendingOrders().length !== 1 || this.pendingOrders()[0] !== order) return;
    const code = this.paymentForm.controls.code.value;
    this.paymentForm.reset();
    this.busy.set(true); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: {
      title: 'تأیید پرداخت با کد',
      message: 'تسویه سفارش به مبلغ ' + this.money(order.netAmount) +
        ' ریال با کد پرداخت. در صورت تأیید سرور، کد مصرف و اشتراک فعال خواهد شد.',
      acceptLabel: 'تأیید پرداخت', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(
      switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        return this.service.redeemPaymentCode(order, scope, code);
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        if (attempted && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: () => this.notice.set('پرداخت با کد تأیید شد. وضعیت اعتبار اشتراک از سرور دریافت می‌شود.'),
      error: err => {
        this.blocked.set(true);
        const reason = err?.error?.code;
        this.notice.set(reason === 'payment_code_amount_mismatch' ? 'مبلغ کد پرداخت با مبلغ نهایی سفارش برابر نیست.' :
          ['invalid_payment_code', 'payment_code_invalid_or_unavailable'].includes(reason) ?
            'کد پرداخت نامعتبر یا غیرقابل استفاده است.' :
            'پرداخت تأیید نشد. مبلغ، اعتبار کد و وضعیت سفارش را بررسی کنید.');
      },
    });
  }
}
