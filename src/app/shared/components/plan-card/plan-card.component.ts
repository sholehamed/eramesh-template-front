import { Component, computed, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { isValidPlanPrice } from '../../util/plan-price';

/** Presentation only: a card is not a quote, a purchase or an entitlement. */
export interface PlanCardModel {
  key: string;
  title: string;
  subtitle: string;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  badge: string | null;
  recommended: boolean;
  features: readonly string[];
}

@Component({
  selector: 'app-plan-card',
  imports: [MatButtonModule, RouterLink],
  styleUrl: './plan-card.component.scss',
  template: `
    <article class="single-pricing-box" [class.pro-card]="plan().recommended || !!plan().badge">
      @if (plan().badge || plan().recommended) {
        <div class="pro-badge">{{ plan().badge || 'پیشنهادی' }}</div>
      }
      <h3>{{ plan().title }}</h3>
      @if (plan().subtitle) { <p class="plan-description">{{ plan().subtitle }}</p> }
      @for (offer of offers(); track offer.cycle) {
        <div class="price">
          <strong>{{ formatMoney(offer.amount) }}</strong>
          <span>ریال / {{ offer.cycle === 'monthly' ? 'ماه' : 'سال' }}</span>
        </div>
        @if (offer.cycle === 'yearly' && saving() > 0) {
          <p class="saving">{{ formatMoney(saving()) }} ریال کمتر از ۱۲ پرداخت ماهانه</p>
        }
        @if (checkoutEnabled()) {
          <a mat-button class="offer-action" routerLink="/start"
            [queryParams]="{ plan: plan().key, billingCycle: offer.cycle }">
            {{ offer.label }} <span aria-hidden="true">←</span>
          </a>
        } @else {
          <button mat-button class="offer-action" type="button" disabled>
            {{ offer.label }} <span aria-hidden="true">←</span>
          </button>
        }
      } @empty {
        <p>در حال حاضر دوره‌ای برای ثبت‌نام موجود نیست.</p>
      }
      @if (plan().features.length) {
        <div class="features-title">امکانات پلن</div>
        <ul class="features-list">
          @for (feature of plan().features; track $index) {
            <li><span aria-hidden="true">✓</span>{{ feature }}</li>
          }
        </ul>
      }
    </article>
  `,
})
export class PlanCardComponent {
  readonly plan = input.required<PlanCardModel>();
  // Fail closed: the admin preview never has a checkout link.
  readonly checkoutEnabled = input(false);
  readonly offers = computed(() => {
    const plan = this.plan();
    const rows: { cycle: 'monthly' | 'yearly'; amount: number; label: string }[] = [];
    if (isValidPlanPrice(plan.monthlyPrice)) rows.push({ cycle: 'monthly', amount: plan.monthlyPrice, label: 'انتخاب ماهانه' });
    if (isValidPlanPrice(plan.yearlyPrice)) rows.push({ cycle: 'yearly', amount: plan.yearlyPrice, label: 'انتخاب سالانه' });
    return rows;
  });
  readonly saving = computed(() => {
    const { monthlyPrice, yearlyPrice } = this.plan();
    return isValidPlanPrice(monthlyPrice) && isValidPlanPrice(yearlyPrice)
      ? Math.max(0, monthlyPrice * 12 - yearlyPrice) : 0;
  });
  private readonly money = new Intl.NumberFormat('fa-IR');
  formatMoney(amount: number): string { return this.money.format(amount); }
}
