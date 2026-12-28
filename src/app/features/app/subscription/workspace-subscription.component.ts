import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, forkJoin, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { OrderOffer, PlanOrder, WorkspaceSubscriptionService } from './workspace-subscription.service';

@Component({
  selector: 'app-workspace-subscription',
  imports: [PageHeaderComponent, GridComponent, MatButtonModule, MatCardModule, MatDialogModule],
  template: `
    <app-page-header />
    <mat-card class="mb-25 border-radius">
      <mat-card-header><mat-card-title>سفارش‌های اشتراک</mat-card-title></mat-card-header>
      <mat-card-content>
        <p>ایجاد سفارش به معنی پرداخت یا فعال شدن اشتراک نیست. مبلغ نهایی در سفارش ثبت‌شده مشخص می‌شود.</p>
        <button mat-button type="button" [disabled]="loading() || busy()" (click)="load()">به‌روزرسانی</button>
        @if (loading()) { <p role="status">در حال دریافت اطلاعات...</p> }
        @if (error()) { <p role="alert">{{ error() }}</p> }
        @if (notice()) { <p role="status">{{ notice() }}</p> }
        @if (!loading() && !error() && !orders().length) { <p>هنوز سفارشی ثبت نشده است.</p> }
        @if (orders().length) {
          <app-grid [columns]="columns" [data]="rows()" [autoLoad]="false"
            [enablePagination]="false" [enableSearch]="false" [enableAddButton]="false" />
        }
      </mat-card-content>
    </mat-card>
    @if (service.canOrder() && !loading() && !error() && !blocked()) {
      @if (orders().some(isPending)) {
        <p role="status">یک سفارش در انتظار پرداخت دارید. ابتدا وضعیت همان سفارش را پیگیری کنید.</p>
      } @else {
        <mat-card class="mb-25 border-radius">
          <mat-card-header><mat-card-title>پلن‌های قابل سفارش</mat-card-title></mat-card-header>
          <mat-card-content>
            @if (!offers().length) { <p>در حال حاضر طرح قابل خرید منتشر نشده است.</p> }
            <div class="row">
              @for (offer of offers(); track offer.versionId + offer.cycle) {
                <div class="col-md-6 col-lg-4">
                  <mat-card class="mb-25 border-radius">
                    <mat-card-header><mat-card-title>{{ offer.title }}</mat-card-title></mat-card-header>
                    <mat-card-content>
                      <p>{{ cycleLabel(offer.cycle) }}</p>
                      <p>{{ money(offer.amount) }} ریال</p>
                      <button mat-flat-button type="button" [disabled]="busy()" (click)="create(offer)">ایجاد سفارش</button>
                    </mat-card-content>
                  </mat-card>
                </div>
              }
            </div>
          </mat-card-content>
        </mat-card>
      }
    }
  `
})
export class WorkspaceSubscriptionComponent implements OnInit {
  readonly service = inject(WorkspaceSubscriptionService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private scope: string | null = null;
  readonly orders = signal<PlanOrder[]>([]);
  readonly offers = signal<OrderOffer[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly isPending = (row: PlanOrder) => row.status === 'Pending';
  readonly columns: GridColumn[] = [
    { key: 'id', label: 'شناسه سفارش', type: 'text' },
    { key: 'title', label: 'پلن', type: 'text' },
    { key: 'cycle', label: 'دوره', type: 'text' },
    { key: 'amount', label: 'مبلغ نهایی (ریال)', type: 'text' },
    { key: 'state', label: 'وضعیت سفارش', type: 'text' },
    { key: 'date', label: 'تاریخ ثبت', type: 'text' },
  ];
  readonly rows = computed<PagedList>(() => ({
    pageNumber: 1, totalPages: 1, totalCount: this.orders().length,
    data: this.orders().map(row => ({ id: row.id,
      title: this.offers().find(x => x.versionId === row.planVersionId)?.title ?? row.planVersionId,
      cycle: this.cycleLabel(row.billingCycle), amount: this.money(row.netAmount),
      state: ({ Pending: 'در انتظار پرداخت', Settled: 'تسویه‌شده', Cancelled: 'لغوشده', Refunded: 'بازپرداخت‌شده' })[row.status],
      date: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium' }).format(new Date(row.quotedAtUtc)) })),
  }));
  cycleLabel(cycle: string): string { return cycle === 'monthly' ? 'ماهانه' : 'سالانه'; }
  money(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }
  ngOnInit(): void { this.load(); }
  load(): void {
    if (this.loading() || this.busy()) return;
    this.orders.set([]); this.offers.set([]); this.error.set('');
    const scope = this.scope = this.service.context();
    if (!scope || !this.service.canRead()) { this.error.set('دسترسی به سفارش‌ها تأیید نشد.'); return; }
    this.loading.set(true);
    forkJoin({ orders: this.service.orders(scope), offers: this.service.offers(scope) })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          if (this.service.context() !== scope) { this.error.set('فضای کاری تغییر کرده است.'); return; }
          this.orders.set(result.orders); this.offers.set(result.offers); this.blocked.set(false);
        },
        error: err => this.error.set(err.status === 401 || err.status === 403 ?
          'دسترسی به سفارش‌ها تأیید نشد.' : 'دریافت سفارش‌ها یا پلن‌ها ناموفق بود. دوباره به‌روزرسانی کنید.'),
      });
  }
  create(offer: OrderOffer): void {
    const scope = this.scope;
    if (!scope || this.service.context() !== scope || !this.service.canOrder() ||
        this.busy() || this.loading() || this.blocked() || this.orders().some(this.isPending)) return;
    this.busy.set(true); this.notice.set(''); this.error.set('');
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { data: {
      title: 'ایجاد سفارش اشتراک',
      message: offer.title + ' — ' + this.cycleLabel(offer.cycle) + ' — ' + this.money(offer.amount) +
        ' ریال. این اقدام پرداخت یا فعال‌سازی نیست.',
      acceptLabel: 'ایجاد سفارش', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(
      switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        return this.service.create(offer, scope, crypto.randomUUID());
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        if (attempted && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: row => this.notice.set(row.status === 'Pending' ?
        'سفارش ثبت شد و در انتظار پرداخت است.' : 'وضعیت سفارش از سرور دریافت شد.'),
      error: () => { this.blocked.set(true); this.notice.set('نتیجه ایجاد سفارش تأیید نشد. وضعیت سفارش‌ها را بررسی کنید.'); },
    });
  }
}
