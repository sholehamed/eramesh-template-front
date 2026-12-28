import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BillingCycle, PublicPlanCatalogService } from '../../public/public-plan-catalog.service';

export interface OrderOffer { versionId: string; title: string; cycle: BillingCycle; amount: number; }
export interface PlanOrder {
  id: string; tenantId: string; planVersionId: string;
  status: 'Pending' | 'Settled' | 'Cancelled' | 'Refunded';
  billingCycle: BillingCycle; currency: 'IRR'; grossAmount: number; discountAmount: number; netAmount: number;
  quotedAtUtc: string; settledAtUtc: string | null;
  settlementKind: string | null; settlementReference: string | null;
}
export type SubscriptionStatus = 'Active' | 'Inactive' | 'Pending' | 'NotSubscribed' | 'Invalid' | 'Unavailable';
export interface SubscriptionSnapshot {
  status: SubscriptionStatus; reason: string; subscriptionId: string | null; planVersionId: string | null;
  startsAtUtc: string | null; endsAtUtc: string | null; hasCommercialEntitlement: boolean;
}
interface SubscriptionResponse extends SubscriptionSnapshot { moduleCodes: string[]; capabilities: unknown[]; }
const statuses: SubscriptionStatus[] = ['Active', 'Inactive', 'Pending', 'NotSubscribed', 'Invalid', 'Unavailable'];
interface OrderResult { ok: boolean; code: string; order: PlanOrder | null; subscriptionId: string | null; }
const guid = (v: unknown): v is string => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const denied = () => new HttpErrorResponse({ status: 403 });
const invalid = () => new HttpErrorResponse({ status: 502 });
export const couponPattern = /^[0-9A-Fa-f]{24}$/;
export const paymentCodePattern = /^PAY-[0-9A-F]{32}$/i;
const money = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

@Injectable({ providedIn: 'root' })
export class WorkspaceSubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly catalog = inject(PublicPlanCatalogService);
  private readonly url = environment.apiUrl + '/tenant/workspace/subscription/orders';
  context(): string | null {
    const s = this.workspace.session();
    return s ? s.user.id + ':' + s.context.tenantId : null;
  }
  canRead(): boolean { return this.workspace.allows('TENANT.SUBSCRIPTION.READ', 'PAGE', '/dashboard/subscription'); }
  canOrder(): boolean {
    return this.canRead() && this.workspace.allows('TENANT.SUBSCRIPTION.ORDER', 'ACTION', '/dashboard/subscription');
  }
  currentSubscription(expected: string): Observable<SubscriptionSnapshot> {
    if (!expected || !this.canRead() || this.context() !== expected) return throwError(denied);
    return this.http.get<SubscriptionResponse>(environment.apiUrl + '/tenant/workspace/subscription/me').pipe(map(value => {
      if (!this.canRead() || this.context() !== expected) throw denied();
      if (!value || !statuses.includes(value.status) || typeof value.reason !== 'string' ||
          value.hasCommercialEntitlement !== (value.status === 'Active') ||
          !Array.isArray(value.moduleCodes) || value.moduleCodes.some(x => typeof x !== 'string') ||
          !Array.isArray(value.capabilities)) throw invalid();
      const noPeriod = value.subscriptionId === null && value.planVersionId === null &&
        value.startsAtUtc === null && value.endsAtUtc === null;
      const validPeriod = guid(value.subscriptionId) && guid(value.planVersionId) &&
        typeof value.startsAtUtc === 'string' && typeof value.endsAtUtc === 'string' &&
        Date.parse(value.startsAtUtc) < Date.parse(value.endsAtUtc);
      if ((!noPeriod && !validPeriod) ||
          (value.reason === 'subscription_expired' && (value.status !== 'Inactive' || !validPeriod)) ||
          (value.status === 'Active' && (!validPeriod || !value.moduleCodes.length)) ||
          (value.status !== 'Active' && (value.moduleCodes.length || value.capabilities.length))) throw invalid();
      // Project only facts required by the subscription page; no simulated entitlements.
      return { status: value.status, reason: value.reason, subscriptionId: value.subscriptionId,
        planVersionId: value.planVersionId, startsAtUtc: value.startsAtUtc, endsAtUtc: value.endsAtUtc,
        hasCommercialEntitlement: value.hasCommercialEntitlement };
    }));
  }
  offers(expected: string): Observable<OrderOffer[]> {
    if (!this.canRead() || this.context() !== expected) return throwError(denied);
    return this.catalog.listPlans().pipe(map(plans => {
      if (!this.canRead() || this.context() !== expected) throw denied();
      const offers: OrderOffer[] = [];
      for (const plan of plans) {
        if (!guid(plan.versionId)) continue;
        for (const cycle of ['monthly', 'yearly'] as const) {
          const amount = cycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;
          if (money(amount) && amount > 0) offers.push({ versionId: plan.versionId, title: plan.title, cycle, amount });
        }
      }
      return offers;
    }));
  }
  private validate(row: PlanOrder, tenant: string): boolean {
    return !!row && guid(row.id) && guid(row.tenantId) && row.tenantId.toLowerCase() === tenant.toLowerCase() &&
      guid(row.planVersionId) && ['Pending','Settled','Cancelled','Refunded'].includes(row.status) &&
      ['monthly','yearly'].includes(row.billingCycle) && row.currency === 'IRR' &&
      money(row.grossAmount) && money(row.discountAmount) && money(row.netAmount) &&
      Math.abs(row.grossAmount - row.discountAmount - row.netAmount) < 0.001 &&
      typeof row.quotedAtUtc === 'string' && Number.isFinite(Date.parse(row.quotedAtUtc)) &&
      (row.status !== 'Settled' || (typeof row.settledAtUtc === 'string' &&
        Number.isFinite(Date.parse(row.settledAtUtc)) && !!row.settlementKind));
  }
  orders(expected: string): Observable<PlanOrder[]> {
    const tenant = this.workspace.session()?.context.tenantId;
    if (!tenant || this.context() !== expected || !this.canRead()) return throwError(denied);
    return this.http.get<PlanOrder[]>(this.url).pipe(map(rows => {
      if (this.context() !== expected || !this.canRead()) throw denied();
      if (!Array.isArray(rows) || rows.length > 50 || rows.some(r => !this.validate(r, tenant)) ||
          new Set(rows.map(r => r.id.toLowerCase())).size !== rows.length) throw invalid();
      return rows;
    }));
  }
  create(offer: OrderOffer, expected: string, key: string, couponCode?: string): Observable<PlanOrder> {
    const tenant = this.workspace.session()?.context.tenantId;
    if (!tenant || this.context() !== expected || !this.canOrder()) return throwError(denied);
    if (!guid(offer.versionId) || !['monthly','yearly'].includes(offer.cycle) ||
        !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) return throwError(invalid);
    if (couponCode !== undefined && !couponPattern.test(couponCode)) return throwError(invalid);
    const body = { planVersionId: offer.versionId, billingCycle: offer.cycle, idempotencyKey: key,
      ...(couponCode === undefined ? {} : { couponCode }) };
    return this.workspace.load().pipe(
      switchMap(() => this.context() === expected && this.canOrder() ? this.bff.csrf() : throwError(denied)),
      switchMap(() => this.context() === expected && this.canOrder() ?
        this.http.post<OrderResult>(this.url, body) : throwError(denied)),
      map(result => {
        if (this.context() !== expected || !this.canOrder()) throw denied();
        const row = result?.order;
        if (result?.ok !== true || !row || !this.validate(row, tenant) ||
            row.planVersionId.toLowerCase() !== offer.versionId.toLowerCase() || row.billingCycle !== offer.cycle)
          throw invalid();
        return row;
      }),
    );
  }
  redeemPaymentCode(order: PlanOrder, expected: string, code: string): Observable<PlanOrder> {
    const tenant = this.workspace.session()?.context.tenantId;
    if (!tenant || this.context() !== expected || !this.canOrder()) return throwError(denied);
    if (!this.validate(order, tenant) || order.status !== 'Pending' || order.netAmount <= 0 ||
        !paymentCodePattern.test(code)) return throwError(invalid);
    return this.workspace.load().pipe(
      switchMap(() => this.context() === expected && this.canOrder() ? this.bff.csrf() : throwError(denied)),
      switchMap(() => this.context() === expected && this.canOrder() ?
        this.http.post<OrderResult>(this.url + '/' + order.id + '/redeem-payment-code', { code }) : throwError(denied)),
      map(result => {
        if (this.context() !== expected || !this.canOrder()) throw denied();
        const row = result?.order;
        if (result?.ok !== true || !guid(result.subscriptionId) || !row || !this.validate(row, tenant) ||
            row.id.toLowerCase() !== order.id.toLowerCase() ||
            row.planVersionId.toLowerCase() !== order.planVersionId.toLowerCase() ||
            row.billingCycle !== order.billingCycle || row.grossAmount !== order.grossAmount ||
            row.discountAmount !== order.discountAmount || row.netAmount !== order.netAmount ||
            row.status !== 'Settled' || row.settlementKind !== 'PaymentCode') throw invalid();
        return row;
      }),
    );
  }
}
