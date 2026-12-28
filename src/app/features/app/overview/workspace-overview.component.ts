import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { CountWidgetComponent } from '../../../shared/components/count-widget/count-widget.component';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { remainingDays, subscriptionDate, subscriptionLabel, SubscriptionSnapshot, WorkspaceSubscriptionService } from '../subscription/workspace-subscription.service';

@Component({
  selector: 'app-workspace-overview',
  imports: [PageHeaderComponent, CountWidgetComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    @if (workspace.summary(); as summary) {
      <div class="row">
        <div class="col-md-8">
          <mat-card class="mb-25 border-radius">
            <mat-card-header><mat-card-title>{{ summary.tenant.name }}</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (summary.mainBranch; as main) {
                <p>شعبه اصلی: {{ main.name }}</p>
                <p>{{ main.city }} — {{ main.address }}</p>
              } @else {
                <p>شعبه اصلی ثبت نشده است.</p>
              }
            </mat-card-content>
          </mat-card>
        </div>
        <div class="col-md-4">
          <app-count-widget Title="تعداد شعب" Icon="store" [Value]="summary.branchesCount" />
        </div>
      </div>
      @if (billing.canRead() && billing.context() === billingScope() && !billingDenied()) {
        <mat-card class="mb-25 border-radius">
          <mat-card-header><mat-card-title>وضعیت اشتراک</mat-card-title></mat-card-header>
          <mat-card-content>
            @if (billingLoading()) {
              <p role="status">در حال دریافت وضعیت اشتراک…</p>
            } @else if (billingSnapshot(); as current) {
              <p role="status">{{ subscriptionLabel(current) }}</p>
              @if (current.planVersionId) {
                <p>پلن: {{ current.planTitle ?? 'نام پلن در دسترس نیست' }}</p>
              }
              @if (current.endsAtUtc) {
                <p>پایان اعتبار: {{ subscriptionDate(current.endsAtUtc) }}</p>
                @if (current.status === 'Active') {
                  <p>مدت اعتبار باقی‌مانده: حدود {{ remainingDays(current.endsAtUtc) }} روز</p>
                }
              }
            } @else if (billingError()) {
              <p role="alert">دریافت وضعیت اشتراک ممکن نشد.</p>
              <button mat-button type="button" (click)="reloadBilling()">تلاش مجدد</button>
            }
            <a mat-flat-button routerLink="/dashboard/subscription">مدیریت اشتراک و سفارش‌ها</a>
          </mat-card-content>
        </mat-card>
      }
    } @else {
      <p role="status">اطلاعات فضای کاری در دسترس نیست.</p>
    }
  `,
})
export class WorkspaceOverviewComponent {
  readonly workspace = inject(TenantWorkspaceService);
  readonly billing = inject(WorkspaceSubscriptionService);
  readonly billingScope = signal<string | null>(null);
  readonly billingSnapshot = signal<SubscriptionSnapshot | null>(null);
  readonly billingLoading = signal(false);
  readonly billingError = signal(false);
  readonly billingDenied = signal(false);
  private readonly refreshBilling = signal(0);
  readonly subscriptionLabel = subscriptionLabel;
  readonly subscriptionDate = subscriptionDate;
  readonly remainingDays = remainingDays;

  constructor() {
    effect(onCleanup => {
      const scope = this.billing.context();
      const allowed = this.billing.canRead();
      this.refreshBilling();
      this.billingSnapshot.set(null);
      this.billingScope.set(scope);
      this.billingLoading.set(false);
      this.billingError.set(false);
      this.billingDenied.set(false);
      if (!allowed || !scope) return;
      this.billingLoading.set(true);
      const request = this.billing.currentSubscription(scope).subscribe({
        next: current => {
          if (this.billing.context() !== scope || !this.billing.canRead()) return;
          this.billingSnapshot.set(current);
          this.billingLoading.set(false);
        },
        error: err => {
          if (this.billing.context() !== scope || !this.billing.canRead()) return;
          this.billingLoading.set(false);
          if (err.status === 401 || err.status === 403) this.billingDenied.set(true);
          else this.billingError.set(true);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  reloadBilling(): void { this.refreshBilling.update(value => value + 1); }
}
