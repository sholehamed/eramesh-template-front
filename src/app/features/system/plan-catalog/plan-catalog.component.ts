import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog.component';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CustomInputComponent, CustomCheckboxComponent } from '../../../shared/components/form-components';
import { Observable } from 'rxjs';
import { PlanCatalogBillingComponent } from './plan-catalog-billing.component';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { canAttestOrder, validAttestation, CommercialModule, DraftDetails, DraftPreview, PendingOrder, PlanCatalogService, PlanRow, Price, publicationIssueLabel } from './plan-catalog.service';

type CatalogSection = 'plans' | 'orders' | 'codes';

@Component({
  selector: 'app-plan-catalog',
  imports: [SkeletonComponent, LoadingButtonComponent, PageHeaderComponent, GridComponent, MatCardModule, MatButtonModule, RouterLink, PlanCatalogBillingComponent, ReactiveFormsModule, CustomInputComponent, CustomCheckboxComponent],
  template: `
    <app-page-header />
    <div class="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
      <nav class="d-flex flex-wrap gap-2" aria-label="بخش‌های مدیریت پلن و اشتراک">
        @for (item of sections; track item.id) {
          <button mat-stroked-button type="button" class="catalog-section"
            [class.current]="section() === item.id" [attr.aria-current]="section() === item.id ? 'page' : null"
            [disabled]="loading() || sectionLocked()" (click)="selectSection(item.id)">{{ item.label }}</button>
        }
      </nav>
      <div class="action-toolbar">
        @if (section() === 'plans' && canCreate() && !loading() && !error() && !mutating()) {
          <button mat-flat-button type="button" routerLink="/system/plan-catalog/create">
            <i class="material-symbols-outlined" aria-hidden="true">add</i>پلن جدید
          </button>
        }
        @if (section() !== 'codes' || error() || loading()) {
          <app-loading-button label="به‌روزرسانی" icon="refresh" variant="outlined" [loading]="loading()" (action)="load()" loadingLabel="در حال دریافت…"
                [disabled]="sectionLocked()" />
        }
      </div>
    </div>
    @if (notice()) { <p role="status">{{ notice() }}</p> }
    @if (loading()) {
      <app-skeleton kind="rows" />
    } @else if (error()) {
      <p role="alert">{{ error() }}</p>
    } @else {
      @if (section() === 'plans') {
      <div class="catalog-counts mb-3">
        <mat-card class="p-3"><span>پلن‌های موجود در فهرست</span><strong>{{ count(plans()?.totalCount ?? 0) }}</strong></mat-card>
        <mat-card class="p-3"><span>دارای نسخه منتشرشده</span><strong>{{ count(publishedCount()) }}</strong></mat-card>
        <mat-card class="p-3"><span>دارای پیش‌نویس</span><strong>{{ count(draftCount()) }}</strong></mat-card>
      </div>
      @if (reviewing()) { <app-skeleton kind="rows" /> }
      @if (selected(); as detail) {
        <mat-card class="mb-3 p-3">
          <div class="d-flex justify-content-between align-items-center">
            <h5>بررسی نهایی انتشار — {{ detail.draft.content.displayTitle }} (نسخه {{ detail.draft.versionNumber }})</h5>
            <button mat-button [disabled]="mutating()" (click)="selected.set(null)">بستن</button>
          </div>
          <p>{{ detail.draft.content.displaySubtitle }}</p>
          <p>کد پلن: {{ detail.draft.planCode }} | ترتیب نمایش: {{ detail.draft.content.displayOrder }}
             | پلن پیشنهادی: {{ detail.draft.content.isRecommended ? 'بله' : 'خیر' }}</p>
          @if (detail.draft.content.badgeText) { <p>نشان: {{ detail.draft.content.badgeText }}</p> }
          @if (detail.draft.parentPlanVersionId) { <p>نسخه والد: {{ detail.draft.parentPlanVersionId }}</p> }
          <p>وضعیت بررسی سرور: {{ detail.preview.canPublish ? 'آماده انتشار' : 'دارای موارد نیازمند اصلاح' }}</p>
          @if (detail.preview.issues.length) {
            <ul>@for (issue of detail.preview.issues; track $index) { <li>{{ issueLabel(issue) }}</li> }</ul>
          }
          <h6>ماژول‌های مستقیم</h6>
          <p>{{ detail.draft.content.moduleCodes?.join('، ') || 'بدون ماژول مستقیم' }}</p>
          <h6>ماژول‌های مؤثر</h6>
          <p>{{ detail.preview.effectiveModuleCodes.join('، ') || 'پلن پایه؛ بدون امکانات تجاری' }}</p>
          <h6>قیمت‌ها</h6>
          <ul>@for (price of detail.draft.content.prices ?? []; track $index) {
            <li>{{ cycle(price.billingCycle) }}: {{ money(price.amount, price.currency) }}
              — {{ offerState(price) }}
              @if (price.saleStartsAtUtc) { | شروع: {{ localDate(price.saleStartsAtUtc) }} }
              @if (price.saleEndsAtUtc) { | پایان: {{ localDate(price.saleEndsAtUtc) }} }
            </li>
          } @empty { <li>قیمتی تعریف نشده است.</li> }</ul>
          <h6>قابلیت‌های مستقیم این نسخه</h6>
          <ul>@for (cap of detail.draft.content.capabilities ?? []; track $index) {
            <li>{{ cap.code }}: {{ cap.isUnlimited ? 'نامحدود' : (cap.booleanValue != null ? (cap.booleanValue ? 'فعال' : 'غیرفعال') : cap.integerValue ?? cap.modes?.join('، ') ?? '—') }}</li>
          } @empty { <li>قابلیتی تعریف نشده است.</li> }</ul>
          <h6>موارد نمایشی</h6>
          <ul>@for (item of detail.draft.content.displayItems ?? []; track $index) {
            <li>{{ item.title }} — {{ item.description }} ({{ item.kind }} {{ item.code || '' }}، ترتیب {{ item.sortOrder }}{{ item.isHighlighted ? '، برجسته' : '' }})</li>
          } @empty { <li>مورد نمایشی تعریف نشده است.</li> }</ul>
          <div class="d-flex flex-wrap gap-2">
            @if (canEdit()) {
              <button mat-stroked-button type="button" [disabled]="reviewing() || mutating()"
                [routerLink]="['/system/plan-catalog', detail.draft.id, 'edit']">اصلاح پیش‌نویس</button>
            }
            @if (detail.canPublish && detail.preview.canPublish === true) {
              <app-loading-button label="انتشار نسخه بررسی‌شده" [loading]="mutation() === 'publish'" (action)="publish()" loadingLabel="در حال انتشار…"
                [disabled]="reviewing() || mutating()" />
            }
          </div>
        </mat-card>
      }
      <app-grid title="پلن‌ها" [columns]="planColumns" [data]="plans()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false"
        [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.draftVersionId) {
            <app-loading-button label="بررسی انتشار" variant="text" [loading]="reviewId() === row.draftVersionId" (action)="review(row.draftVersionId)" loadingLabel="در حال بررسی…"
              [disabled]="reviewing() || mutating()" />
            @if (canEdit()) {
              <button mat-button [disabled]="mutating() || reviewing()" [routerLink]="['/system/plan-catalog', row.draftVersionId, 'edit']">ویرایش</button>
            }
          } @else if (canRevise() && row.isActive && (row.latestVersionStatus === 'Published' || row.latestVersionStatus === 'Retired')) {
            <app-loading-button label="نسخه جدید" variant="text" [loading]="mutation() === 'revise:' + row.id" (action)="revise(row)" loadingLabel="در حال ایجاد…"
              [disabled]="reviewing() || mutating()" />
          }
        </ng-template>
      </app-grid>
      @if (plans()?.totalCount === 300) { <p>حداکثر ۳۰۰ پلن توسط سرویس برگردانده می‌شود.</p> }
      @if (plans()?.totalCount === 0) {
        <mat-card class="mb-3 p-3">
          <h5>هنوز پلنی تعریف نشده است</h5>
          <p>برای شروع، یک پلن بسازید؛ سپس قیمت و امکانات آن را تنظیم و نسخه را منتشر کنید.</p>
          @if (canCreate()) { <a mat-flat-button routerLink="/system/plan-catalog/create">ایجاد نخستین پلن</a> }
        </mat-card>
      }
      <mat-card class="mb-3 p-3">
        <h5>امکانات تجاری قابل انتخاب در پلن‌ها</h5>
        <ul>@for (module of modules(); track module.code) {
          <li>{{ module.title }} ({{ module.code }})</li>
        } @empty { <li>ماژول تجاری ثبت نشده است؛ هنوز می‌توانید پلن پایه بدون ماژول تجاری ایجاد کنید.</li> }</ul>
      </mat-card>
      }
      @if (section() === 'orders') {
      <p>فقط سفارش‌های در انتظار پرداخت نمایش داده می‌شوند؛ این فهرست تاریخچه کامل اشتراک‌ها نیست.</p>
      <app-grid title="سفارش‌های در انتظار پرداخت" [columns]="orderColumns" [data]="orders()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" [enableActions]="canAttest()">
        <ng-template #actionTemplate let-row>
          @if (canAttest() && payable(row)) {
            <button mat-button [disabled]="mutating() || reviewing()" (click)="selectAttestation(row.id)">تأیید پرداخت دستی</button>
          }
        </ng-template>
      </app-grid>
      @if (canAttest() && selectedOrder(); as order) {
        <mat-card class="mb-25 p-3">
          <h5>تأیید پرداخت خارج از سامانه</h5>
          <p>شناسه سفارش: {{ order.id }}</p>
          <p>مستأجر: {{ order.tenantId }}</p>
          <p>مبلغ نهایی: {{ money(order.netAmount, order.currency) }}</p>
          <p>ابتدا دریافت واقعی همین مبلغ را خارج از سامانه بررسی کنید. این اقدام جایگزین استعلام درگاه بانکی نیست.</p>
          <form [formGroup]="attestationForm" (ngSubmit)="attest()">
            <app-custom-input controlName="receiptReference" label="شماره پیگیری یا شناسه رسید" autocomplete="off"
              [validationErrors]="referenceErrors" />
            <app-custom-checkbox controlName="paymentVerified"
              label="دریافت مبلغ نهایی همین سفارش را مستقلاً بررسی و تأیید کرده‌ام." />
            <div class="d-flex flex-wrap gap-2">
              <app-loading-button label="تأیید و فعال‌سازی اشتراک" type="submit" [loading]="mutation() === 'attest'" loadingLabel="در حال تأیید…"
              [disabled]="reviewing() || mutating() || !attestationValid()" />
              <button mat-button type="button" [disabled]="mutating()" (click)="clearAttestation()">انصراف</button>
            </div>
          </form>
        </mat-card>
      }
      @if (orders()?.totalCount === 100) { <p>حداکثر ۱۰۰ سفارش توسط سرویس برگردانده می‌شود.</p> }
      }
      @if (codesOpened()) {
        <section [hidden]="section() !== 'codes'" aria-label="کدهای تخفیف و پرداخت">
          <app-plan-catalog-billing [planOptions]="publishedPlanOptions()" />
        </section>
      }
    }
  `,
  styles: `
    .catalog-section.current { color: var(--headingColor); border-color: var(--primaryColor); background: var(--surfaceColor); font-weight: 600; }
    .catalog-counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: .75rem; }
    .catalog-counts mat-card { display: grid; gap: .5rem; }
    .catalog-counts span { color: var(--mutedColor); }
    .catalog-counts strong { color: var(--headingColor); font-size: 1.65rem; }
  `,
})
export class PlanCatalogComponent {
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private requestedReview = inject(ActivatedRoute).snapshot.queryParamMap.get('review');
  readonly sections: { id: CatalogSection; label: string }[] = [
    { id: 'plans', label: 'پلن‌ها' },
    { id: 'orders', label: 'سفارش‌های در انتظار پرداخت' },
    { id: 'codes', label: 'کدهای تخفیف و پرداخت' },
  ];
  readonly section = signal<CatalogSection>('plans');
  readonly codesOpened = signal(false);
  readonly billing = viewChild(PlanCatalogBillingComponent);
  readonly sectionLocked = computed(() => this.reviewing() || this.mutating() ||
    !!this.billing()?.busy() || !!this.billing()?.secret());
  readonly publishedCount = signal(0);
  readonly draftCount = signal(0);
  readonly count = (value: number) => value.toLocaleString('fa-IR');
  selectSection(section: CatalogSection) {
    if (this.loading() || this.sectionLocked() || this.section() === section) return;
    if (this.section() === 'orders') this.clearAttestation();
    if (section === 'codes') this.codesOpened.set(true);
    this.section.set(section);
  }

  readonly canRevise = signal(false);
  readonly canAttest = signal(false);
  private readonly pendingOrders = signal<PendingOrder[]>([]);
  readonly selectedOrder = signal<PendingOrder | null>(null);
  readonly payable = canAttestOrder;
  readonly issueLabel = publicationIssueLabel;
  readonly attestationForm = new FormGroup({
    receiptReference: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6), Validators.maxLength(160)] }),
    paymentVerified: new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue }),
  });
  readonly referenceErrors = [
    { type: 'required', message: 'شماره پیگیری الزامی است.' },
    { type: 'minlength', message: 'شماره پیگیری حداقل ۶ نویسه باشد.' },
    { type: 'maxlength', message: 'شماره پیگیری حداکثر ۱۶۰ نویسه باشد.' },
  ];
  readonly mutation = signal<'confirming' | 'publish' | 'attest' | `revise:${string}` | null>(null);
  readonly mutating = computed(() => this.mutation() !== null);
  readonly notice = signal('');
  readonly canCreate = signal(false);
  readonly canEdit = signal(false);
  readonly loading = signal(false);
  readonly reviewId = signal<string | null>(null);
  readonly reviewing = computed(() => this.reviewId() !== null);
  readonly error = signal('');
  readonly plans = signal<PagedList | null>(null);
  readonly publishedPlanOptions = signal<{ id: string; name: string }[]>([]);
  readonly orders = signal<PagedList | null>(null);
  readonly modules = signal<CommercialModule[]>([]);
  readonly selected = signal<{ draft: DraftDetails; preview: DraftPreview; canPublish: boolean } | null>(null);
  readonly planColumns: GridColumn[] = [
    { key: 'name', label: 'نام پلن' }, { key: 'code', label: 'کد' }, { key: 'activeLabel', label: 'وضعیت' },
    { key: 'latestVersionNumber', label: 'آخرین نسخه' }, { key: 'statusLabel', label: 'وضعیت آخرین نسخه' },
    { key: 'publicationLabel', label: 'نسخه منتشرشده' },
  ];
  readonly orderColumns: GridColumn[] = [
    { key: 'id', label: 'شناسه سفارش' }, { key: 'tenantId', label: 'شناسه مستاجر' },
    { key: 'planVersionId', label: 'نسخه پلن' }, { key: 'cycleLabel', label: 'دوره' },
    { key: 'grossLabel', label: 'مبلغ پایه' }, { key: 'discountLabel', label: 'تخفیف' },
    { key: 'netLabel', label: 'قابل پرداخت' }, { key: 'quotedLabel', label: 'تاریخ سفارش' },
  ];
  constructor() {
    this.destroyRef.onDestroy(() => this.clearAttestation());
    this.load();
  }

  selectAttestation(id: string) {
    if (!this.canAttest() || this.loading() || this.reviewing() || this.mutating()) return;
    this.clearAttestation();
    const order = this.pendingOrders().find(x => x.id === id);
    if (order && canAttestOrder(order)) this.selectedOrder.set(order);
  }
  clearAttestation() { this.selectedOrder.set(null); this.attestationForm.reset(); }
  attestationValid() { return this.attestationForm.valid && validAttestation(this.attestationForm.getRawValue()); }
  attest() {
    const order = this.selectedOrder();
    if (!this.canAttest() || !order || !this.pendingOrders().includes(order) || !canAttestOrder(order) ||
        this.loading() || this.reviewing() || this.mutating() || !this.attestationValid()) return;
    const input = this.attestationForm.getRawValue();
    this.clearAttestation();
    this.confirmMutation('attest', 'تأیید نهایی پرداخت دستی',
      'دریافت ' + this.money(order.netAmount, order.currency) + ' برای سفارش ' + order.id +
      ' متعلق به مستأجر ' + order.tenantId + ' تأیید شود؟ در صورت پذیرش سرور اشتراک فعال خواهد شد.',
      'تأیید پرداخت', () => this.service.attestExternal(order, input),
      'پرداخت دستی ثبت و فعال‌سازی اشتراک توسط سرور تأیید شد.');
  }

  load() {
    if (this.loading() || this.sectionLocked()) return;
    this.loading.set(true); this.error.set(''); this.canCreate.set(false); this.canEdit.set(false); this.canRevise.set(false);
    this.canAttest.set(false); this.pendingOrders.set([]); this.clearAttestation();
    this.plans.set(null); this.orders.set(null); this.modules.set([]); this.selected.set(null);
    this.publishedCount.set(0); this.draftCount.set(0);
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.plans.set(this.page(result.plans.map(plan => ({ ...plan,
          activeLabel: plan.isActive ? 'فعال' : 'غیرفعال',
          publicationLabel: plan.latestPublishedVersionId ? 'دارد' : 'ندارد',
          statusLabel: plan.latestVersionStatus === 'Draft' ? 'پیش‌نویس' :
            plan.latestVersionStatus === 'Published' ? 'منتشرشده' : plan.latestVersionStatus === 'Retired' ? 'بازنشسته' : plan.latestVersionStatus ?? '—',
        }))));
        this.publishedCount.set(result.plans.filter(x => !!x.latestPublishedVersionId).length);
        this.draftCount.set(result.plans.filter(x => !!x.draftVersionId).length);
        this.publishedPlanOptions.set(result.plans.filter(x => !!x.latestPublishedVersionId)
          .map(x => ({ id: x.latestPublishedVersionId!, name: x.name })));
        this.modules.set(result.modules);
        this.canCreate.set(result.canCreate); this.canEdit.set(result.canEdit); this.canRevise.set(result.canRevise);
        this.canAttest.set(result.canAttest); this.pendingOrders.set(result.orders);
        this.orders.set(this.page(result.orders.map(order => ({ ...order,
          cycleLabel: this.cycle(order.billingCycle), grossLabel: this.money(order.grossAmount, order.currency),
          discountLabel: this.money(order.discountAmount, order.currency), netLabel: this.money(order.netAmount, order.currency),
          quotedLabel: new Date(order.quotedAtUtc).toLocaleString('fa-IR'),
        }))));
        this.loading.set(false);
        // Consume once after a successful catalog read, never auto-publish.
        const requested = this.requestedReview;
        this.requestedReview = null;
        if (requested) {
          if (result.plans.some(plan => plan.draftVersionId === requested)) this.review(requested);
          else this.notice.set('پیش‌نویس درخواستی دیگر در فهرست موجود نیست.');
        }
      },
      error: () => { this.error.set('دریافت اطلاعات ناموفق بود. دسترسی و اتصال را بررسی کنید.'); this.loading.set(false); },
    });
  }

  review(versionId: string) {
    if (this.loading() || this.reviewing() || this.mutating()) return;
    this.selected.set(null); this.reviewId.set(versionId);
    this.service.review(versionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.selected.set(result); this.reviewId.set(null); },
      error: () => {
        this.reviewId.set(null);
        this.canCreate.set(false); this.canEdit.set(false); this.canRevise.set(false);
        this.canAttest.set(false); this.pendingOrders.set([]); this.clearAttestation();
        this.plans.set(null); this.orders.set(null); this.modules.set([]);
        this.error.set('بررسی پیش‌نویس ناموفق بود. برای دریافت مجدد اطلاعات بروزرسانی کنید.');
      },
    });
  }

  revise(plan: PlanRow) {
    if (!this.canRevise() || !plan.isActive || plan.draftVersionId ||
        !['Published', 'Retired'].includes(plan.latestVersionStatus ?? '')) return;
    this.confirmMutation(`revise:${plan.id}`, 'ایجاد نسخه جدید', 'نسخه جدید پیش‌نویس از پلن «' + plan.name +
      '» ساخته می‌شود. نسخه منتشرشده فعلی تغییری نمی‌کند.', 'ایجاد نسخه',
      () => this.service.revise(plan.id), 'نسخه جدید ایجاد شد.');
  }

  publish() {
    const review = this.selected();
    if (!review?.canPublish || review.preview.canPublish !== true) return;
    this.confirmMutation('publish', 'انتشار پلن', 'نسخه ' + review.draft.versionNumber + ' از پلن «' +
      review.draft.content.displayTitle + '» منتشر می‌شود و محتوای آن دیگر قابل ویرایش نیست.',
      'انتشار', () => this.service.publish(review.draft.id, review.preview.fingerprint),
      'نسخه پلن منتشر شد.');
  }

  private confirmMutation<T>(action: 'publish' | 'attest' | `revise:${string}`, title: string, message: string, acceptLabel: string,
    run: () => Observable<T>, success: string) {
    if (this.loading() || this.reviewing() || this.mutating()) return;
    this.mutation.set('confirming'); this.notice.set('');
    this.dialog.open(ConfirmDialogComponent, { width: '420px', data: { title, message, acceptLabel } })
      .afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(confirmed => {
        if (confirmed !== true) { this.mutation.set(null); return; }
        this.mutation.set(action);
        run().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: () => { this.mutation.set(null); this.notice.set(success); this.load(); },
          error: () => {
            this.mutation.set(null); this.selected.set(null);
            this.canCreate.set(false); this.canEdit.set(false); this.canRevise.set(false);
            this.canAttest.set(false); this.pendingOrders.set([]); this.clearAttestation();
            this.plans.set(null); this.orders.set(null); this.modules.set([]);
            this.error.set('نتیجه عملیات تأیید نشد. برای بررسی وضعیت واقعی، فهرست را بروزرسانی کنید.');
          },
        });
      });
  }
  localDate(value: string) { return new Date(value).toLocaleString('fa-IR'); }
  offerState(price: Price): string {
    if (price.isActive !== true) return price.isActive === false ? 'غیرفعال' : 'وضعیت نامشخص';
    if (price.saleEndsAtUtc && Date.parse(price.saleEndsAtUtc) <= Date.now()) return 'منقضی';
    if (price.saleStartsAtUtc && Date.parse(price.saleStartsAtUtc) > Date.now()) return 'در انتظار شروع';
    return 'فعال';
  }

  cycle(value: string) { return value === 'monthly' ? 'ماهانه' : value === 'yearly' ? 'سالانه' : value; }
  money(value: number, currency: string) {
    return new Intl.NumberFormat('fa-IR').format(value) + ' ' + (currency === 'IRR' ? 'ریال' : currency);
  }
  private page(data: unknown[]): PagedList { return { data, pageNumber: 1, totalPages: 1, totalCount: data.length }; }
}
