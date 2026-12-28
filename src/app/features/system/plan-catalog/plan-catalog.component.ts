import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog.component';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CustomInputComponent, CustomCheckboxComponent } from '../../../shared/components/form-components';
import { Observable } from 'rxjs';
import { PlanCatalogBillingComponent } from './plan-catalog-billing.component';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { canAttestOrder, validAttestation, CommercialModule, DraftDetails, DraftPreview, PendingOrder, PlanCatalogService, PlanRow } from './plan-catalog.service';

@Component({
  selector: 'app-plan-catalog',
  imports: [PageHeaderComponent, GridComponent, MatCardModule, MatButtonModule, RouterLink, PlanCatalogBillingComponent, ReactiveFormsModule, CustomInputComponent, CustomCheckboxComponent],
  template: `
    <app-page-header />
    <div class="d-flex align-items-center justify-content-between mb-3">
      <p class="mb-0">کاتالوگ مرکزی پلن‌ها و سفارش‌های در انتظار پرداخت</p>
      <div class="d-flex gap-2">
        @if (canCreate() && !loading() && !error() && !mutating()) {
          <button mat-flat-button routerLink="/system/plan-catalog/create">پلن جدید</button>
        }
        <button mat-stroked-button [disabled]="loading() || reviewing() || mutating()" (click)="load()">بروزرسانی</button>
      </div>
    </div>
    @if (notice()) { <p role="status">{{ notice() }}</p> }
    @if (mutating()) { <p role="status">در حال انجام عملیات...</p> }
    @if (loading()) {
      <p role="status">در حال دریافت اطلاعات...</p>
    } @else if (error()) {
      <p role="alert">{{ error() }}</p>
    } @else {
      <app-grid title="پلن‌ها" [columns]="planColumns" [data]="plans()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false"
        [enableAddButton]="false" [enableActions]="true">
        <ng-template #actionTemplate let-row>
          @if (row.draftVersionId) {
            <button mat-button [disabled]="reviewing() || mutating()" (click)="review(row.draftVersionId)">مشاهده پیش‌نویس</button>
            @if (canEdit()) {
              <button mat-button [disabled]="mutating() || reviewing()" [routerLink]="['/system/plan-catalog', row.draftVersionId, 'edit']">ویرایش</button>
            }
          } @else if (canRevise() && row.isActive && (row.latestVersionStatus === 'Published' || row.latestVersionStatus === 'Retired')) {
            <button mat-button [disabled]="reviewing() || mutating()" (click)="revise(row)">نسخه جدید</button>
          }
        </ng-template>
      </app-grid>
      @if (plans()?.totalCount === 300) { <p>حداکثر ۳۰۰ پلن توسط سرویس برگردانده می‌شود.</p> }
      @if (reviewing()) { <p role="status">در حال بررسی پیش‌نویس...</p> }
      @if (selected(); as detail) {
        <mat-card class="mb-3 p-3">
          <div class="d-flex justify-content-between align-items-center">
            <h5>{{ detail.draft.content.displayTitle }} — نسخه {{ detail.draft.versionNumber }}</h5>
            <button mat-button [disabled]="mutating()" (click)="selected.set(null)">بستن</button>
          </div>
          <p>{{ detail.draft.content.displaySubtitle }}</p>
          <p>کد پلن: {{ detail.draft.planCode }} | ترتیب نمایش: {{ detail.draft.content.displayOrder }}
             | پلن پیشنهادی: {{ detail.draft.content.isRecommended ? 'بله' : 'خیر' }}</p>
          @if (detail.draft.content.badgeText) { <p>نشان: {{ detail.draft.content.badgeText }}</p> }
          @if (detail.draft.parentPlanVersionId) { <p>نسخه والد: {{ detail.draft.parentPlanVersionId }}</p> }
          <p>وضعیت بررسی سرور: {{ detail.preview.canPublish ? 'آماده انتشار' : 'دارای موارد نیازمند اصلاح' }}</p>
          @if (detail.preview.issues.length) {
            <ul>@for (issue of detail.preview.issues; track $index) { <li>{{ issue }}</li> }</ul>
          }
          <h6>ماژول‌های مستقیم</h6>
          <p>{{ detail.draft.content.moduleCodes?.join('، ') || 'بدون ماژول مستقیم' }}</p>
          <h6>ماژول‌های مؤثر</h6>
          <p>{{ detail.preview.effectiveModuleCodes.join('، ') || 'بدون ماژول مؤثر' }}</p>
          <h6>قیمت‌ها</h6>
          <ul>@for (price of detail.draft.content.prices ?? []; track $index) {
            <li>{{ cycle(price.billingCycle) }}: {{ money(price.amount, price.currency) }}
              — {{ price.isActive === true ? 'فعال' : price.isActive === false ? 'غیرفعال' : 'وضعیت نامشخص' }}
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
          @if (detail.canPublish && detail.preview.canPublish === true) {
            <button mat-flat-button [disabled]="mutating() || reviewing()" (click)="publish()">انتشار نسخه بررسی‌شده</button>
          }
        </mat-card>
      }
      <mat-card class="mb-3 p-3">
        <h5>ماژول‌های تجاری قابل عرضه</h5>
        <ul>@for (module of modules(); track module.code) {
          <li>{{ module.title }} ({{ module.code }})</li>
        } @empty { <li>ماژول تجاری ثبت‌شده‌ای برای این محصول وجود ندارد.</li> }</ul>
      </mat-card>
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
              <button mat-flat-button type="submit" [disabled]="mutating() || reviewing() || !attestationValid()">تأیید و فعال‌سازی اشتراک</button>
              <button mat-button type="button" [disabled]="mutating()" (click)="clearAttestation()">انصراف</button>
            </div>
          </form>
        </mat-card>
      }
      @if (orders()?.totalCount === 100) { <p>حداکثر ۱۰۰ سفارش توسط سرویس برگردانده می‌شود.</p> }
      <app-plan-catalog-billing [planOptions]="publishedPlanOptions()" />
    }
  `,
})
export class PlanCatalogComponent {
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  readonly canRevise = signal(false);
  readonly canAttest = signal(false);
  private readonly pendingOrders = signal<PendingOrder[]>([]);
  readonly selectedOrder = signal<PendingOrder | null>(null);
  readonly payable = canAttestOrder;
  readonly attestationForm = new FormGroup({
    receiptReference: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6), Validators.maxLength(160)] }),
    paymentVerified: new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue }),
  });
  readonly referenceErrors = [
    { type: 'required', message: 'شماره پیگیری الزامی است.' },
    { type: 'minlength', message: 'شماره پیگیری حداقل ۶ نویسه باشد.' },
    { type: 'maxlength', message: 'شماره پیگیری حداکثر ۱۶۰ نویسه باشد.' },
  ];
  readonly mutating = signal(false);
  readonly notice = signal('');
  readonly canCreate = signal(false);
  readonly canEdit = signal(false);
  readonly loading = signal(false);
  readonly reviewing = signal(false);
  readonly error = signal('');
  readonly plans = signal<PagedList | null>(null);
  readonly publishedPlanOptions = signal<{ id: string; name: string }[]>([]);
  readonly orders = signal<PagedList | null>(null);
  readonly modules = signal<CommercialModule[]>([]);
  readonly selected = signal<{ draft: DraftDetails; preview: DraftPreview; canPublish: boolean } | null>(null);
  readonly planColumns: GridColumn[] = [
    { key: 'name', label: 'نام پلن' }, { key: 'code', label: 'کد' }, { key: 'activeLabel', label: 'وضعیت' },
    { key: 'latestVersionNumber', label: 'آخرین نسخه' }, { key: 'statusLabel', label: 'وضعیت نسخه' },
    { key: 'publishedVersions', label: 'نسخه‌های منتشرشده' },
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
    this.confirmMutation('تأیید نهایی پرداخت دستی',
      'دریافت ' + this.money(order.netAmount, order.currency) + ' برای سفارش ' + order.id +
      ' متعلق به مستأجر ' + order.tenantId + ' تأیید شود؟ در صورت پذیرش سرور اشتراک فعال خواهد شد.',
      'تأیید پرداخت', () => this.service.attestExternal(order, input),
      'پرداخت دستی ثبت و فعال‌سازی اشتراک توسط سرور تأیید شد.');
  }

  load() {
    if (this.loading() || this.reviewing() || this.mutating()) return;
    this.loading.set(true); this.error.set(''); this.canCreate.set(false); this.canEdit.set(false); this.canRevise.set(false);
    this.canAttest.set(false); this.pendingOrders.set([]); this.clearAttestation();
    this.plans.set(null); this.orders.set(null); this.modules.set([]); this.selected.set(null);
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.plans.set(this.page(result.plans.map(plan => ({ ...plan,
          activeLabel: plan.isActive ? 'فعال' : 'غیرفعال',
          statusLabel: plan.latestVersionStatus === 'Draft' ? 'پیش‌نویس' :
            plan.latestVersionStatus === 'Published' ? 'منتشرشده' : plan.latestVersionStatus === 'Retired' ? 'بازنشسته' : plan.latestVersionStatus ?? '—',
        }))));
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
      },
      error: () => { this.error.set('دریافت اطلاعات ناموفق بود. دسترسی و اتصال را بررسی کنید.'); this.loading.set(false); },
    });
  }

  review(versionId: string) {
    if (this.loading() || this.reviewing() || this.mutating()) return;
    this.selected.set(null); this.reviewing.set(true);
    this.service.review(versionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.selected.set(result); this.reviewing.set(false); },
      error: () => {
        this.reviewing.set(false);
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
    this.confirmMutation('ایجاد نسخه جدید', 'نسخه جدید پیش‌نویس از پلن «' + plan.name +
      '» ساخته می‌شود. نسخه منتشرشده فعلی تغییری نمی‌کند.', 'ایجاد نسخه',
      () => this.service.revise(plan.id), 'نسخه جدید ایجاد شد.');
  }

  publish() {
    const review = this.selected();
    if (!review?.canPublish || review.preview.canPublish !== true) return;
    this.confirmMutation('انتشار پلن', 'نسخه ' + review.draft.versionNumber + ' از پلن «' +
      review.draft.content.displayTitle + '» منتشر می‌شود و محتوای آن دیگر قابل ویرایش نیست.',
      'انتشار', () => this.service.publish(review.draft.id, review.preview.fingerprint),
      'نسخه پلن منتشر شد.');
  }

  private confirmMutation<T>(title: string, message: string, acceptLabel: string,
    run: () => Observable<T>, success: string) {
    if (this.loading() || this.reviewing() || this.mutating()) return;
    this.mutating.set(true); this.notice.set('');
    this.dialog.open(ConfirmDialogComponent, { width: '420px', data: { title, message, acceptLabel } })
      .afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(confirmed => {
        if (confirmed !== true) { this.mutating.set(false); return; }
        run().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: () => { this.mutating.set(false); this.notice.set(success); this.load(); },
          error: () => {
            this.mutating.set(false); this.selected.set(null);
            this.canCreate.set(false); this.canEdit.set(false); this.canRevise.set(false);
            this.canAttest.set(false); this.pendingOrders.set([]); this.clearAttestation();
            this.plans.set(null); this.orders.set(null); this.modules.set([]);
            this.error.set('نتیجه عملیات تأیید نشد. برای بررسی وضعیت واقعی، فهرست را بروزرسانی کنید.');
          },
        });
      });
  }
  localDate(value: string) { return new Date(value).toLocaleString('fa-IR'); }
  cycle(value: string) { return value === 'monthly' ? 'ماهانه' : value === 'yearly' ? 'سالانه' : value; }
  money(value: number, currency: string) {
    return new Intl.NumberFormat('fa-IR').format(value) + ' ' + (currency === 'IRR' ? 'ریال' : currency);
  }
  private page(data: unknown[]): PagedList { return { data, pageNumber: 1, totalPages: 1, totalCount: data.length }; }
}
