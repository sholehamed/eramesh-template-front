import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PlanCatalogBillingService, CouponInput, PaymentCodeInput } from './plan-catalog-billing.service';

describe('PlanCatalogBillingService', () => {
  let service: PlanCatalogBillingService, http: HttpTestingController;
  const root = '/api/system/PlanCatalog', access = '/api/system/UiAccess/me';
  const page = 'system.plan-catalog', id = '11111111-2222-3333-4444-555555555555';
  const decision = (coupon: boolean, pay: boolean) => ({ schemaVersion: 2, entries: [
    { key: page, route: '/system/plan-catalog', type: 'PAGE', allowed: true },
    { key: page + '.action.manage-coupons', type: 'ACTION', allowed: coupon },
    { key: page + '.action.manage-payment-codes', type: 'ACTION', allowed: pay },
  ] });
  const window = () => ({ title: 'Synthetic', startsAtUtc: new Date().toISOString(),
    endsAtUtc: new Date(Date.now() + 86400000).toISOString() });
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlanCatalogBillingService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('only reads allowed catalogs and strips any unexpected secret fields', () => {
    service.load().subscribe(result => {
      expect(result.canCoupons).toBe(true); expect(result.canPayment).toBe(false);
      expect(result.coupons[0].id).toBe(id);
      expect(result.coupons[0]).not.toHaveProperty('secretCode');
    });
    http.expectOne(access).flush(decision(true, false));
    http.expectNone(root + '/payment-codes');
    http.expectOne(root + '/coupons').flush([{ id, title: 'Synthetic', secretCode: 'not-list-data' }]);
  });
  it('issues a coupon only after fresh permission and returns only the reveal', () => {
    const input: CouponInput = { ...window(), kind: 'Percentage', value: 100, planVersionId: null, maxUses: 2, maxUsesPerTenant: 1 };
    const secret = 'A'.repeat(24);
    service.issueCoupon(input).subscribe(result => expect(result).toBe(secret));
    http.expectOne(access).flush(decision(true, false));
    const req = http.expectOne({ method: 'POST', url: root + '/coupons' });
    expect(req.request.body).toEqual(input);
    req.flush({ ok: true, code: 'coupon_issued', coupon: { id }, secretCode: secret });
  });
  it('issues a payment code with a distinct format and checks disable authorization independently', () => {
    const input: PaymentCodeInput = { ...window(), amount: 12000 }, secret = 'PAY-' + 'B'.repeat(32);
    service.issuePayment(input).subscribe(result => expect(result).toBe(secret));
    http.expectOne(access).flush(decision(false, true));
    const req = http.expectOne({ method: 'POST', url: root + '/payment-codes' });
    expect(req.request.body).toEqual(input);
    req.flush({ ok: true, code: 'payment_code_issued', paymentCode: { id }, secretCode: secret });
    service.disablePayment(id).subscribe({ error: err => expect(err.message).toBe('access_denied') });
    http.expectOne(access).flush(decision(true, false));
    http.expectNone(root + '/payment-codes/' + id + '/disable');
    service.disablePayment(id).subscribe();
    http.expectOne(access).flush(decision(false, true));
    http.expectOne({ method: 'POST', url: root + '/payment-codes/' + id + '/disable' })
      .flush({ ok: true, code: 'payment_code_disabled' });
  });
  it('rejects invalid values and an unexpected code format without reporting success', () => {
    service.issuePayment({ ...window(), amount: 0 }).subscribe({ error: err => expect(err.message).toBe('invalid_receipt') });
    http.expectNone(access);
    service.issuePayment({ ...window(), amount: 1 }).subscribe({ error: err => expect(err.message).toBe('invalid_receipt') });
    http.expectOne(access).flush(decision(false, true));
    http.expectOne(root + '/payment-codes').flush({ ok: true, code: 'payment_code_issued', paymentCode: { id }, secretCode: 'A'.repeat(24) });
  });
});
