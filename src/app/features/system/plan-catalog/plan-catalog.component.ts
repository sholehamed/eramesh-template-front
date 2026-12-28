import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { CommercialModule, DraftDetails, DraftPreview, PlanCatalogService } from './plan-catalog.service';

@Component({
  selector: 'app-plan-catalog',
  imports: [PageHeaderComponent, GridComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    <div class="d-flex align-items-center justify-content-between mb-3">
      <p class="mb-0">کاتالوگ مرکزی پلن‌ها و سفارش‌های در انتظار پرداخت</p>
      <div class="d-flex gap-2">
        @if (canCreate() && !loading() && !error()) {
          <button mat-flat-button routerLink="/system/plan-catalog/create">پلن جدید</button>
        }
        <button mat-stroked-button [disabled]="loading() || reviewing()" (click)="load()">بروزرسانی</button>
      </div>
    </div>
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
            <button mat-button [disabled]="reviewing()" (click)="review(row.draftVersionId)">مشاهده پیش‌نویس</button>
            @if (canEdit()) {
              <button mat-button [routerLink]="['/system/plan-catalog', row.draftVersionId, 'edit']">ویرایش</button>
            }
          }
        </ng-template>
      </app-grid>
      @if (plans()?.totalCount === 300) { <p>حداکثر ۳۰۰ پلن توسط سرویس برگردانده می‌شود.</p> }
      @if (reviewing()) { <p role="status">در حال بررسی پیش‌نویس...</p> }
      @if (selected(); as detail) {
        <mat-card class="mb-3 p-3">
          <div class="d-flex justify-content-between align-items-center">
            <h5>{{ detail.draft.content.displayTitle }} — نسخه {{ detail.draft.versionNumber }}</h5>
            <button mat-button (click)="selected.set(null)">بستن</button>
          </div>
          <p>{{ detail.draft.content.displaySubtitle }}</p>
          <p>وضعیت بررسی سرور: {{ detail.preview.canPublish ? 'آماده انتشار' : 'دارای موارد نیازمند اصلاح' }}</p>
          @if (detail.preview.issues.length) {
            <ul>@for (issue of detail.preview.issues; track $index) { <li>{{ issue }}</li> }</ul>
          }
          <h6>ماژول‌های مؤثر</h6>
          <p>{{ detail.preview.effectiveModuleCodes.join('، ') || 'بدون ماژول مؤثر' }}</p>
          <h6>قیمت‌ها</h6>
          <ul>@for (price of detail.draft.content.prices ?? []; track $index) {
            <li>{{ cycle(price.billingCycle) }}: {{ money(price.amount, price.currency) }}</li>
          } @empty { <li>قیمتی تعریف نشده است.</li> }</ul>
          <h6>قابلیت‌ها</h6>
          <ul>@for (cap of detail.draft.content.capabilities ?? []; track $index) {
            <li>{{ cap.code }}: {{ cap.isUnlimited ? 'نامحدود' : (cap.booleanValue != null ? (cap.booleanValue ? 'فعال' : 'غیرفعال') : cap.integerValue ?? cap.modes?.join('، ') ?? '—') }}</li>
          } @empty { <li>قابلیتی تعریف نشده است.</li> }</ul>
          <h6>موارد نمایشی</h6>
          <ul>@for (item of detail.draft.content.displayItems ?? []; track $index) {
            <li>{{ item.title }} — {{ item.description }}</li>
          } @empty { <li>مورد نمایشی تعریف نشده است.</li> }</ul>
        </mat-card>
      }
      <mat-card class="mb-3 p-3">
        <h5>ماژول‌های تجاری قابل عرضه</h5>
        <ul>@for (module of modules(); track module.code) {
          <li>{{ module.title }} ({{ module.code }})</li>
        } @empty { <li>ماژول تجاری ثبت‌شده‌ای برای این محصول وجود ندارد.</li> }</ul>
      </mat-card>
      <app-grid title="سفارش‌های در انتظار پرداخت" [columns]="orderColumns" [data]="orders()"
        [autoLoad]="false" [enableSearch]="false" [enablePagination]="false" [enableAddButton]="false" />
      @if (orders()?.totalCount === 100) { <p>حداکثر ۱۰۰ سفارش توسط سرویس برگردانده می‌شود.</p> }
    }
  `,
})
export class PlanCatalogComponent {
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly canCreate = signal(false);
  readonly canEdit = signal(false);
  readonly loading = signal(false);
  readonly reviewing = signal(false);
  readonly error = signal('');
  readonly plans = signal<PagedList | null>(null);
  readonly orders = signal<PagedList | null>(null);
  readonly modules = signal<CommercialModule[]>([]);
  readonly selected = signal<{ draft: DraftDetails; preview: DraftPreview } | null>(null);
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
  constructor() { this.load(); }

  load() {
    if (this.loading() || this.reviewing()) return;
    this.loading.set(true); this.error.set(''); this.canCreate.set(false); this.canEdit.set(false);
    this.plans.set(null); this.orders.set(null); this.modules.set([]); this.selected.set(null);
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.plans.set(this.page(result.plans.map(plan => ({ ...plan,
          activeLabel: plan.isActive ? 'فعال' : 'غیرفعال',
          statusLabel: plan.latestVersionStatus === 'Draft' ? 'پیش‌نویس' :
            plan.latestVersionStatus === 'Published' ? 'منتشرشده' : plan.latestVersionStatus === 'Retired' ? 'بازنشسته' : plan.latestVersionStatus ?? '—',
        }))));
        this.modules.set(result.modules);
        this.canCreate.set(result.canCreate); this.canEdit.set(result.canEdit);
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
    if (this.loading() || this.reviewing()) return;
    this.selected.set(null); this.reviewing.set(true);
    this.service.review(versionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.selected.set(result); this.reviewing.set(false); },
      error: () => {
        this.reviewing.set(false);
        this.canCreate.set(false); this.canEdit.set(false);
        this.plans.set(null); this.orders.set(null); this.modules.set([]);
        this.error.set('بررسی پیش‌نویس ناموفق بود. برای دریافت مجدد اطلاعات بروزرسانی کنید.');
      },
    });
  }

  cycle(value: string) { return value === 'monthly' ? 'ماهانه' : value === 'yearly' ? 'سالانه' : value; }
  money(value: number, currency: string) {
    return new Intl.NumberFormat('fa-IR').format(value) + ' ' + (currency === 'IRR' ? 'ریال' : currency);
  }
  private page(data: unknown[]): PagedList { return { data, pageNumber: 1, totalPages: 1, totalCount: data.length }; }
}
