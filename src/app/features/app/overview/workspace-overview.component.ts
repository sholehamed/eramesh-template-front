import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { forkJoin, timeout } from 'rxjs';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { TenantBrandState } from '../../../shared/services/product-configuration.service';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { CountWidgetComponent } from '../../../shared/components/count-widget/count-widget.component';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { remainingDays, subscriptionDate, subscriptionLabel, SubscriptionSnapshot, WorkspaceSubscriptionService } from '../subscription/workspace-subscription.service';

type SetupStatus = 'done' | 'todo' | 'unknown';
interface SetupStep { key: string; title: string; description: string; status: SetupStatus; route: string; action: string; }

@Component({
  selector: 'app-workspace-overview',
  imports: [PageHeaderComponent, CountWidgetComponent, MatCardModule, MatButtonModule, RouterLink, MatProgressBarModule, LoadingButtonComponent],
  styleUrl: './workspace-overview.component.scss',
  template: `
    <app-page-header />
    @if (workspace.summary(); as summary) {
      @if (setupSteps().length) {
        <section class="setup-card action-surface" aria-labelledby="setup-title">
          <div class="setup-heading">
            <div>
              <h2 id="setup-title">راه‌اندازی فضای کاری</h2>
              <p>مراحل در دسترس شما برای آماده‌سازی کسب‌وکار و وب‌سایت.</p>
            </div>
            @if (setupPercent() !== null) {
              <strong class="setup-percent">{{ formatNumber(setupPercent()!) }}٪</strong>
            }
          </div>
          @if (setupPercent() !== null) {
            <mat-progress-bar mode="determinate" [value]="setupPercent()!" aria-label="پیشرفت راه‌اندازی" />
            <p class="setup-count" role="status">{{ formatNumber(completedSteps()) }} از {{ formatNumber(setupSteps().length) }} مرحله تکمیل شده است.</p>
          } @else {
            <p role="status" class="setup-count">{{ websiteLoading() || billingLoading() ? 'در حال بررسی وضعیت مراحل…' : 'وضعیت همه مراحل قابل تأیید نیست.' }}</p>
          }
          <ul class="setup-steps">
            @for (step of setupSteps(); track step.key) {
              <li [attr.data-step]="step.key">
                <span class="step-icon" [class.complete]="step.status === 'done'" aria-hidden="true">{{ step.status === 'done' ? '✓' : step.status === 'unknown' ? '؟' : '○' }}</span>
                <div class="step-description">
                  <h3>{{ step.title }}</h3>
                  <p>{{ step.description }}</p>
                  <span class="step-status" [class.complete]="step.status === 'done'">{{ step.status === 'done' ? 'تکمیل شده' : step.status === 'unknown' ? 'نامشخص' : 'در انتظار تکمیل' }}</span>
                </div>
                <a mat-stroked-button [routerLink]="step.route">{{ step.action }}</a>
              </li>
            }
          </ul>
          @if (websiteError()) {
            <div class="setup-feedback">
              <p role="alert">دریافت وضعیت وب‌سایت و هویت بصری ممکن نشد.</p>
              <app-loading-button label="تلاش مجدد" variant="outlined" [loading]="websiteLoading()" (action)="reloadWebsite()" />
            </div>
          }
          @if (setupPercent() === 100) {
            <p class="setup-complete" role="status">تمام مراحل نمایش‌داده‌شده تکمیل شده‌اند.</p>
          }
          @if (hasBrandingSteps()) { <p class="setup-note">لوگو و آیکن مرورگر پیشنهادهای تکمیلی هستند؛ برای فعال‌سازی اشتراک الزامی نیستند.</p> }
        </section>
      }
      <div class="row">
        <div class="col-md-8">
          <mat-card class="mb-25 border-radius action-surface">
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
        <mat-card class="mb-25 border-radius action-surface">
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
  private readonly website = inject(WorkspaceWebsiteService);
  private readonly websiteScope = signal<string | null>(null);
  private readonly websiteSnapshot = signal<{ site: WebsiteEditor; brand: TenantBrandState } | null>(null);
  readonly websiteLoading = signal(false);
  readonly websiteError = signal(false);
  private readonly websiteDenied = signal(false);
  private readonly refreshWebsite = signal(0);
  private readonly canManageWebsite = computed(() => this.workspace.allows('TENANT.WEBSITE.MANAGE', 'ACTION', '/dashboard/business'));
  private readonly canEditBusiness = computed(() => this.workspace.allows('TENANT.BUSINESS.UPDATE', 'ACTION', '/dashboard/business'));
  readonly setupSteps = computed<SetupStep[]>(() => {
    const summary = this.workspace.summary();
    const scope = this.billing.context();
    if (!summary || !scope) return [];
    const steps: SetupStep[] = [];
    if (this.billing.canRead() && this.workspace.allows('TENANT.SUBSCRIPTION.ORDER', 'ACTION', '/dashboard/subscription') &&
        this.billingScope() === scope && !this.billingDenied()) {
      const current = this.billingSnapshot();
      const needsPurchase = current && (['Pending', 'NotSubscribed'].includes(current.status) ||
        (current.status === 'Inactive' && current.reason === 'subscription_expired'));
      const status: SetupStatus = current?.status === 'Active' ? 'done' : needsPurchase ? 'todo' : 'unknown';
      steps.push({ key: 'subscription', title: 'فعال‌سازی اشتراک', description: 'انتخاب پلن و تسویه سفارش اشتراک.',
        status, route: '/dashboard/subscription', action: status === 'done' ? 'مدیریت اشتراک' : 'ادامه خرید' });
    }
    if (this.canEditBusiness()) {
      const profile = summary.profile;
      const complete = !!profile && [profile.displayName, profile.city, profile.address].every(value => typeof value === 'string' && !!value.trim());
      steps.push({ key: 'business', title: 'اطلاعات کسب‌وکار', description: 'نام، شهر و نشانی فضای کاری.',
        status: complete ? 'done' : 'todo', route: '/dashboard/business/edit', action: 'ویرایش اطلاعات' });
    }
    if (this.canManageWebsite() && this.websiteScope() === scope && !this.websiteDenied()) {
      const snapshot = this.websiteSnapshot();
      const state = (complete: boolean): SetupStatus => snapshot ? (complete ? 'done' : 'todo') : 'unknown';
      const route = '/dashboard/business/website';
      steps.push(
        { key: 'logo', title: 'لوگوی کسب‌وکار', description: 'تصویر برند در محیط عمومی و پنل.', status: state(!!snapshot?.brand.logoVersion), route, action: 'مدیریت لوگو' },
        { key: 'favicon', title: 'آیکن مرورگر', description: 'آیکن تب مرورگر (Favicon).', status: state(!!snapshot?.brand.faviconVersion), route, action: 'مدیریت آیکن' },
        { key: 'content', title: 'محتوای وب‌سایت', description: 'عنوان، معرفی و راه‌های ارتباطی عمومی.', status: state(!!(snapshot?.site.draft || snapshot?.site.published)), route, action: 'ویرایش محتوا' },
        { key: 'publish', title: 'انتشار وب‌سایت', description: 'انتشار نسخه عمومی پس از بررسی پیش‌نویس.', status: state(!!snapshot?.site.published), route, action: 'مدیریت انتشار' },
      );
    }
    return steps;
  });
  readonly hasBrandingSteps = computed(() => this.setupSteps().some(step => step.key === 'logo'));
  readonly completedSteps = computed(() => this.setupSteps().filter(step => step.status === 'done').length);
  readonly setupPercent = computed(() => {
    const steps = this.setupSteps();
    return steps.length && steps.every(step => step.status !== 'unknown') ? Math.round(this.completedSteps() * 100 / steps.length) : null;
  });
  formatNumber(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }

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
    effect(onCleanup => {
      const scope = this.billing.context();
      const allowed = this.canManageWebsite();
      this.refreshWebsite();
      this.websiteSnapshot.set(null);
      this.websiteScope.set(scope);
      this.websiteLoading.set(false);
      this.websiteError.set(false);
      this.websiteDenied.set(false);
      if (!scope || !allowed) return;
      this.websiteLoading.set(true);
      const isCurrent = () => this.billing.context() === scope && this.canManageWebsite();
      const request = forkJoin({ site: this.website.read(), brand: this.website.readBrand() }).pipe(timeout(10000)).subscribe({
        next: result => {
          if (!isCurrent()) return;
          this.websiteSnapshot.set(result);
          this.websiteLoading.set(false);
        },
        error: err => {
          if (!isCurrent()) return;
          this.websiteLoading.set(false);
          if (err?.status === 401 || err?.status === 403) this.websiteDenied.set(true);
          else this.websiteError.set(true);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  reloadWebsite(): void { this.refreshWebsite.update(value => value + 1); }
  reloadBilling(): void { this.refreshBilling.update(value => value + 1); }
}
