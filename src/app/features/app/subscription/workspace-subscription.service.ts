import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BillingCycle, PublicPlanCatalogService } from '../../public/public-plan-catalog.service';

export interface OrderOffer { versionId: string; planKey?: string; title: string; cycle: BillingCycle; amount: number; }
export interface PlanOrder {
  id: string; tenantId: string; planVersionId: string;
  status: 'Pending' | 'Settled' | 'Cancelled' | 'Refunded';
  billingCycle: BillingCycle; currency: 'IRR'; grossAmount: number; discountAmount: number; netAmount: number;
  quotedAtUtc: string; settledAtUtc: string | null;
  settlementKind: string | null; settlementReference: string | null;
}
export interface OrderHistoryRow extends Omit<PlanOrder, 'settlementReference'> { planTitle: string; }
export interface OrderHistoryPage {
  pageNumber: number; totalPages: number; totalCount: number; data: OrderHistoryRow[];
}
export type SubscriptionStatus = 'Active' | 'Inactive' | 'Pending' | 'NotSubscribed' | 'Invalid' | 'Unavailable';
export interface SubscriptionSnapshot {
  status: SubscriptionStatus; reason: string; subscriptionId: string | null; planVersionId: string | null;
  planTitle: string | null; startsAtUtc: string | null; endsAtUtc: string | null; hasCommercialEntitlement: boolean;
  moduleCodes: string[]; features: SubscriptionFeature[]; quotaCodes: string[];
  requestedPlanKey?: string | null; requestedBillingCycle?: BillingCycle | null;
}
export interface SubscriptionFeature { code: string; enabled: boolean | null; modes: string[]; }
interface SubscriptionResponse extends Omit<SubscriptionSnapshot, 'features' | 'quotaCodes' | 'planTitle'> {
  // Older backends may omit presentation metadata during a rolling upgrade.
  planTitle?: string | null;
  capabilities: ResolvedCapability[];
}
interface ResolvedCapability {
  code: string; booleanValue: boolean | null; integerValue: number | null;
  isUnlimited: boolean; modes: string[];
}
export type UsageState = 'Measured' | 'DomainCountUnavailable' | 'InvalidAllowance' |
  'PeriodNotConfigured' | 'PeriodUnavailable' | 'PeriodConflict';
export interface CapabilityUsage {
  code: string; kind: 'PeriodQuota' | 'CountLimit'; state: UsageState; isUnlimited: boolean;
  limit: string | null; currentUsage: string | null; remaining: string | null;
  periodStartUtc: string | null; periodEndUtc: string | null; periodCadence: string | null; overLimit: boolean;
}
export interface UsageProjection {
  status: SubscriptionStatus; reason: string; subscriptionId: string | null; items: CapabilityUsage[];
}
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
const code = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const uniqueCodes = (values: string[]): boolean =>
  new Set(values.map(v => v.toLowerCase())).size === values.length;
const units = (v: unknown): v is string => typeof v === 'string' &&
  /^(0|[1-9][0-9]{0,18})$/.test(v) && BigInt(v) <= 9223372036854775807n;
const validDate = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const cadences = ['SubscriptionTerm', 'MonthlyAnniversary', 'YearlyAnniversary'];
const usageStates: UsageState[] = ['Measured', 'DomainCountUnavailable', 'InvalidAllowance',
  'PeriodNotConfigured', 'PeriodUnavailable', 'PeriodConflict'];

function validCapability(x: ResolvedCapability): boolean {
  if (!x || !code(x.code) || typeof x.isUnlimited !== 'boolean' || !Array.isArray(x.modes) ||
      x.modes.some(v => !code(v)) || !uniqueCodes(x.modes) ||
      (x.booleanValue !== null && typeof x.booleanValue !== 'boolean') ||
      (x.integerValue !== null && (!Number.isInteger(x.integerValue) || x.integerValue < 0))) return false;
  return Number(x.booleanValue !== null) + Number(x.integerValue !== null) +
    Number(x.isUnlimited) + Number(x.modes.length > 0) === 1;
}

function validUsage(x: CapabilityUsage): boolean {
  if (!x || !code(x.code) || !['PeriodQuota', 'CountLimit'].includes(x.kind) ||
      !usageStates.includes(x.state) || typeof x.isUnlimited !== 'boolean' || typeof x.overLimit !== 'boolean' ||
      (x.limit !== null && !units(x.limit)) || (x.currentUsage !== null && !units(x.currentUsage)) ||
      (x.remaining !== null && !units(x.remaining)) ||
      (x.periodCadence !== null && !cadences.includes(x.periodCadence))) return false;
  const noPeriod = x.periodStartUtc === null && x.periodEndUtc === null;
  const period = validDate(x.periodStartUtc) && validDate(x.periodEndUtc) &&
    Date.parse(x.periodStartUtc) < Date.parse(x.periodEndUtc) && x.periodCadence !== null;
  if ((!noPeriod && !period) || (x.isUnlimited && x.limit !== null)) return false;
  if (x.kind === 'CountLimit' && (!noPeriod || x.periodCadence !== null ||
      !['DomainCountUnavailable', 'InvalidAllowance'].includes(x.state))) return false;
  if (x.state === 'DomainCountUnavailable' && x.kind !== 'CountLimit') return false;
  if (x.state !== 'InvalidAllowance' && !x.isUnlimited && x.limit === null) return false;
  if (x.state !== 'Measured')
    return x.currentUsage === null && x.remaining === null && !x.overLimit;
  if (x.kind !== 'PeriodQuota' || !period || !units(x.currentUsage)) return false;
  if (x.isUnlimited) return x.remaining === null && !x.overLimit;
  if (!units(x.limit) || !units(x.remaining)) return false;
  const limit = BigInt(x.limit), used = BigInt(x.currentUsage);
  return x.overLimit === (used > limit) && BigInt(x.remaining) === (used > limit ? 0n : limit - used);
}

// A renewal can occur between the two read calls: never attach another
// period's measurements to the current plan. No client-estimated quota.
export function usageForSubscription(current: SubscriptionSnapshot, usage: UsageProjection | null): UsageProjection | null {
  if (current.status !== 'Active' || usage?.status !== 'Active' ||
      usage.subscriptionId?.toLowerCase() !== current.subscriptionId?.toLowerCase()) return null;
  const codes = new Set(current.quotaCodes.map(v => v.toLowerCase()));
  return usage.items.length === codes.size && usage.items.every(x => codes.has(x.code.toLowerCase())) ? usage : null;
}

/** Match by stable plan code and exact cycle; never substitute a different offer. */
export function requestedOffer(current: SubscriptionSnapshot | null, offers: OrderOffer[]): OrderOffer | null {
  if (current?.status !== 'NotSubscribed' || !current.requestedPlanKey || !current.requestedBillingCycle) return null;
  return offers.find(x => x.planKey === current.requestedPlanKey && x.cycle === current.requestedBillingCycle) ?? null;
}

export function subscriptionLabel(current: SubscriptionSnapshot): string {
  if (current.status === 'Inactive' && current.reason === 'subscription_expired') return 'منقضی‌شده';
  if (current.status === 'Active' && !current.hasCommercialEntitlement) return 'اشتراک پایه فعال';
  return ({
    Active: 'اشتراک معتبر (اعتبار تجاری تأییدشده)',
    Inactive: 'اشتراک غیرفعال یا خارج از دوره اعتبار',
    Pending: 'در انتظار تسویه',
    NotSubscribed: 'اشتراک فعال ندارید',
    Invalid: 'اعتبار اشتراک تأیید نشد',
    Unavailable: 'اطلاعات اعتبار تجاری در دسترس نیست',
  })[current.status];
}
export function remainingDays(end: string): string {
  // Display estimate only: checkout authorization is based on server status.
  return new Intl.NumberFormat('fa-IR').format(Math.max(0, Math.ceil((Date.parse(end) - Date.now()) / 86400000)));
}
export function subscriptionDate(value: string): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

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
  canCancel(): boolean {
    return this.canRead() && this.workspace.allows('TENANT.SUBSCRIPTION.CANCEL', 'ACTION', '/dashboard/subscription');
  }
  currentSubscription(expected: string): Observable<SubscriptionSnapshot> {
    if (!expected || !this.canRead() || this.context() !== expected) return throwError(denied);
    return this.http.get<SubscriptionResponse>(environment.apiUrl + '/tenant/workspace/subscription/me').pipe(map(value => {
      if (!this.canRead() || this.context() !== expected) throw denied();
      if (!value || !statuses.includes(value.status) || typeof value.reason !== 'string' ||
          typeof value.hasCommercialEntitlement !== 'boolean' ||
          !Array.isArray(value.moduleCodes) || value.moduleCodes.some(x => !code(x)) || !uniqueCodes(value.moduleCodes) ||
          !Array.isArray(value.capabilities) || value.capabilities.some(x => !validCapability(x)) ||
          !uniqueCodes(value.capabilities.map(x => x.code))) throw invalid();
      const noPeriod = value.subscriptionId === null && value.planVersionId === null &&
        value.startsAtUtc === null && value.endsAtUtc === null;
      const validPeriod = guid(value.subscriptionId) && guid(value.planVersionId) &&
        typeof value.startsAtUtc === 'string' && typeof value.endsAtUtc === 'string' &&
        Date.parse(value.startsAtUtc) < Date.parse(value.endsAtUtc);
      if ((value.planTitle != null && (!code(value.planTitle) || !validPeriod)) ||
          (!noPeriod && !validPeriod) ||
          (value.reason === 'subscription_expired' && (value.status !== 'Inactive' || !validPeriod)) ||
          (value.status === 'Active' && !validPeriod) ||
          (value.status === 'Active' && value.hasCommercialEntitlement !== (value.moduleCodes.length > 0)) ||
          (value.status === 'Active' && !value.hasCommercialEntitlement &&
            (value.reason !== 'verified_base_subscription' || value.capabilities.length !== 0)) ||
          (value.status === 'Active' && value.hasCommercialEntitlement && value.reason === 'verified_base_subscription') ||
          (value.status !== 'Active' && (value.hasCommercialEntitlement || value.moduleCodes.length || value.capabilities.length))) throw invalid();
      // Numeric allowances in /me are JSON long values; never use them
      // for display or arithmetic. /usage returns exact decimal strings.
      const validIntent = value.status === 'NotSubscribed' && typeof value.requestedPlanKey === 'string' &&
        value.requestedPlanKey.length <= 20 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value.requestedPlanKey) &&
        (value.requestedBillingCycle === 'monthly' || value.requestedBillingCycle === 'yearly');
      return { status: value.status, reason: value.reason, subscriptionId: value.subscriptionId,
        requestedPlanKey: validIntent ? value.requestedPlanKey : null,
        requestedBillingCycle: validIntent ? value.requestedBillingCycle : null,
        planVersionId: value.planVersionId, planTitle: value.planTitle ?? null,
        startsAtUtc: value.startsAtUtc, endsAtUtc: value.endsAtUtc,
        hasCommercialEntitlement: value.hasCommercialEntitlement, moduleCodes: value.moduleCodes,
        features: value.capabilities.filter(x => x.booleanValue !== null || x.modes.length > 0)
          .map(x => ({ code: x.code, enabled: x.booleanValue, modes: x.modes })),
        quotaCodes: value.capabilities.filter(x => x.integerValue !== null || x.isUnlimited).map(x => x.code) };
    }));
  }
  usage(expected: string): Observable<UsageProjection> {
    if (!expected || !this.canRead() || this.context() !== expected) return throwError(denied);
    return this.http.get<UsageProjection>(environment.apiUrl + '/tenant/workspace/subscription/usage').pipe(map(value => {
      if (!this.canRead() || this.context() !== expected) throw denied();
      if (!value || !statuses.includes(value.status) || typeof value.reason !== 'string' ||
          !Array.isArray(value.items) || value.items.some(x => !validUsage(x)) ||
          !uniqueCodes(value.items.map(x => x.code)) ||
          (value.status === 'Active' ? !guid(value.subscriptionId) :
            value.subscriptionId !== null || value.items.length !== 0)) throw invalid();
      return value;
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
          if (money(amount) && amount > 0) offers.push({ versionId: plan.versionId, planKey: plan.key, title: plan.title, cycle, amount });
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
  history(expected: string, pageNumber: number, pageSize: number): Observable<OrderHistoryPage> {
    const tenant = this.workspace.session()?.context.tenantId;
    if (!tenant || this.context() !== expected || !this.canRead()) return throwError(denied);
    if (!Number.isInteger(pageNumber) || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50 ||
        pageNumber < 1 || pageNumber > Math.floor(2147483647 / pageSize)) return throwError(invalid);
    return this.http.get<OrderHistoryPage>(this.url + '/history', { params: { pageNumber, pageSize } }).pipe(map(page => {
      if (this.context() !== expected || !this.canRead()) throw denied();
      if (!page || page.pageNumber !== pageNumber || !Number.isInteger(page.totalCount) ||
          page.totalCount < 0 || page.totalCount > 2147483647 || page.totalPages !== Math.ceil(page.totalCount / pageSize) ||
          !Array.isArray(page.data) || page.data.length > pageSize ||
          page.data.some(r => !r || !code(r.planTitle) || Object.hasOwn(r, 'settlementReference') ||
            (r.settlementKind !== null && !code(r.settlementKind)) ||
            (r.settledAtUtc !== null && !validDate(r.settledAtUtc)) ||
            !this.validate({ ...r, settlementReference: null }, tenant)) ||
          new Set(page.data.map(r => r.id.toLowerCase())).size !== page.data.length) throw invalid();
      return page;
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
  cancel(order: PlanOrder, expected: string): Observable<PlanOrder> {
    const tenant = this.workspace.session()?.context.tenantId;
    if (!tenant || this.context() !== expected || !this.canCancel()) return throwError(denied);
    if (!this.validate(order, tenant) || order.status !== 'Pending' || order.netAmount <= 0 ||
        order.settledAtUtc !== null || order.settlementKind !== null || order.settlementReference !== null)
      return throwError(invalid);
    return this.workspace.load().pipe(
      switchMap(() => this.context() === expected && this.canCancel() ? this.bff.csrf() : throwError(denied)),
      switchMap(() => this.context() === expected && this.canCancel() ?
        this.http.post<OrderResult>(this.url + '/' + order.id + '/cancel', {}) : throwError(denied)),
      map(result => {
        if (this.context() !== expected || !this.canCancel()) throw denied();
        const row = result?.order;
        if (result?.ok !== true || !['order_cancelled', 'already_cancelled'].includes(result.code) ||
            result.subscriptionId !== null || !row || !this.validate(row, tenant) ||
            row.id.toLowerCase() !== order.id.toLowerCase() ||
            row.planVersionId.toLowerCase() !== order.planVersionId.toLowerCase() ||
            row.billingCycle !== order.billingCycle || row.grossAmount !== order.grossAmount ||
            row.discountAmount !== order.discountAmount || row.netAmount !== order.netAmount ||
            row.status !== 'Cancelled' || row.settledAtUtc !== null || row.settlementKind !== null ||
            row.settlementReference !== null) throw invalid();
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
