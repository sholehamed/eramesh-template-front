import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SystemUiAccessService, hasSystemUiAccess } from '../../../shared/services/system-ui-access.service';

const page = 'system.plan-catalog';
const couponAction = page + '.action.manage-coupons';
const paymentAction = page + '.action.manage-payment-codes';
const guid = (v: unknown): v is string => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const deny = () => new Error('access_denied');
const invalid = () => new Error('invalid_receipt');
export interface CodeWindow { title: string; startsAtUtc: string; endsAtUtc: string; }
export interface CouponInput extends CodeWindow {
  kind: 'Percentage' | 'FixedIRR'; value: number; planVersionId: string | null;
  maxUses: number; maxUsesPerTenant: number;
}
export interface PaymentCodeInput extends CodeWindow { amount: number; }
export interface CouponRow extends CouponInput { id: string; settledUses: number; isActive: boolean; }
export interface PaymentCodeRow extends PaymentCodeInput {
  id: string; currency: 'IRR'; isActive: boolean; redeemedOrderId: string | null; redeemedAtUtc: string | null;
}
interface IssueReceipt { ok: boolean; code: string; secretCode: string; coupon?: CouponRow; paymentCode?: PaymentCodeRow; }
interface DisableReceipt { ok?: boolean; code: string; }
export function validWindow(value: CodeWindow): boolean {
  const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
  return !!value.title.trim() && value.title.length <= 120 && utc.test(value.startsAtUtc) && utc.test(value.endsAtUtc) &&
    Date.parse(value.startsAtUtc) < Date.parse(value.endsAtUtc) && Date.parse(value.endsAtUtc) > Date.now();
}
export function validCoupon(value: CouponInput): boolean {
  return validWindow(value) && (value.kind === 'Percentage' || value.kind === 'FixedIRR') &&
    Number.isFinite(value.value) && value.value > 0 &&
    (value.kind === 'Percentage' ? value.value <= 100 : Number.isSafeInteger(value.value)) &&
    (value.planVersionId === null || guid(value.planVersionId)) &&
    Number.isSafeInteger(value.maxUses) && value.maxUses >= 1 && value.maxUses <= 1000000 &&
    Number.isSafeInteger(value.maxUsesPerTenant) && value.maxUsesPerTenant >= 1 &&
    value.maxUsesPerTenant <= value.maxUses;
}
export function validPayment(value: PaymentCodeInput): boolean {
  return validWindow(value) && Number.isSafeInteger(value.amount) && value.amount > 0;
}
@Injectable({ providedIn: 'root' })
export class PlanCatalogBillingService {
  private readonly http = inject(HttpClient);
  private readonly access = inject(SystemUiAccessService);
  private readonly root = environment.apiUrl + '/system/PlanCatalog';

  load() {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, page)) return throwError(deny);
      const canCoupons = hasSystemUiAccess(snapshot, couponAction);
      const canPayment = hasSystemUiAccess(snapshot, paymentAction);
      return forkJoin({
        coupons: canCoupons ? this.http.get<CouponRow[]>(this.root + '/coupons') : of([] as CouponRow[]),
        payments: canPayment ? this.http.get<PaymentCodeRow[]>(this.root + '/payment-codes') : of([] as PaymentCodeRow[]),
      }).pipe(map(result => {
        if (!Array.isArray(result.coupons) || !Array.isArray(result.payments) ||
            result.coupons.length > 200 || result.payments.length > 200 ||
            result.coupons.some(x => !guid(x?.id)) || result.payments.some(x => !guid(x?.id))) throw invalid();
        // Explicit projection: raw secrets and fingerprints are never list data.
        return { canCoupons, canPayment,
          coupons: result.coupons.map(x => ({ id: x.id, title: x.title, kind: x.kind, value: x.value,
            planVersionId: x.planVersionId, startsAtUtc: x.startsAtUtc, endsAtUtc: x.endsAtUtc,
            maxUses: x.maxUses, maxUsesPerTenant: x.maxUsesPerTenant, settledUses: x.settledUses, isActive: x.isActive })),
          payments: result.payments.map(x => ({ id: x.id, title: x.title, amount: x.amount, currency: x.currency,
            startsAtUtc: x.startsAtUtc, endsAtUtc: x.endsAtUtc, isActive: x.isActive,
            redeemedOrderId: x.redeemedOrderId, redeemedAtUtc: x.redeemedAtUtc })) };
      }));
    }));
  }
  issueCoupon(input: CouponInput) {
    if (!validCoupon(input)) return throwError(invalid);
    return this.issue('coupons', couponAction, input, 'coupon_issued');
  }
  issuePayment(input: PaymentCodeInput) {
    if (!validPayment(input)) return throwError(invalid);
    return this.issue('payment-codes', paymentAction, input, 'payment_code_issued');
  }
  private issue(route: string, action: string, input: CouponInput | PaymentCodeInput, expected: string) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, page, action)) return throwError(deny);
      return this.http.post<IssueReceipt>(this.root + '/' + route, input).pipe(map(result => {
        const isCoupon = route === 'coupons';
        const row = isCoupon ? result?.coupon : result?.paymentCode;
        if (result?.ok !== true || result.code !== expected || !row || !guid(row.id) ||
            typeof result.secretCode !== 'string' ||
            !(isCoupon ? /^[0-9a-f]{24}$/i : /^PAY-[0-9a-f]{32}$/i).test(result.secretCode))
          throw invalid();
        return result.secretCode;
      }));
    }));
  }
  disableCoupon(id: string) { return this.disable('coupons', couponAction, id); }
  disablePayment(id: string) { return this.disable('payment-codes', paymentAction, id); }
  private disable(route: string, action: string, id: string) {
    if (!guid(id)) return throwError(invalid);
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, page, action)) return throwError(deny);
      return this.http.post<DisableReceipt>(this.root + '/' + route + '/' + id + '/disable', {}).pipe(map(result => {
        if (route === 'coupons' ? result?.code !== 'coupon_disabled' :
            result?.ok !== true || !['payment_code_disabled', 'payment_code_already_disabled'].includes(result.code)) throw invalid();
        return undefined;
      }));
    }));
  }
}
