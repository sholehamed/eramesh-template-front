import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { WorkspaceSubscriptionService, PlanOrder, OrderOffer, CapabilityUsage, SubscriptionSnapshot,
  UsageProjection, usageForSubscription, requestedOffer } from './workspace-subscription.service';

describe('WorkspaceSubscriptionService', () => {
  const tenant = '11111111-2222-3333-4444-555555555555';
  const versionId = '22222222-2222-3333-4444-555555555555';
  const offer: OrderOffer = { versionId, planKey: 'live', title: 'Plan', cycle: 'monthly', amount: 12000 };
  const order: PlanOrder = { id: '33333333-2222-3333-4444-555555555555', tenantId: tenant,
    planVersionId: versionId, status: 'Pending', billingCycle: 'monthly', currency: 'IRR', grossAmount: 12000,
    discountAmount: 0, netAmount: 12000, quotedAtUtc: '2026-12-28T00:00:00Z', settledAtUtc: null,
    settlementKind: null, settlementReference: null };
  const url = environment.apiUrl + '/tenant/workspace/subscription/orders';
  let service: WorkspaceSubscriptionService, http: HttpTestingController;
  let allowed: boolean, afterRefresh: boolean, cancelAllowed: boolean, actor: string, csrf: number;
  beforeEach(() => {
    allowed = afterRefresh = cancelAllowed = true; actor = 'owner'; csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: {
        session: () => ({ user: { id: actor }, context: { tenantId: tenant } }),
        allows: (key: string, kind: string, route: string) => allowed && route === '/dashboard/subscription' &&
          ((key === 'TENANT.SUBSCRIPTION.READ' && kind === 'PAGE') || (key === 'TENANT.SUBSCRIPTION.ORDER' && kind === 'ACTION') ||
            (key === 'TENANT.SUBSCRIPTION.CANCEL' && kind === 'ACTION' && cancelAllowed)),
        load: () => { allowed = afterRefresh; return of(undefined); },
      } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(WorkspaceSubscriptionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads the actual subscription status and rejects inconsistent active evidence', () => {
    const endpoint = environment.apiUrl + '/tenant/workspace/subscription/me';
    const current = { status: 'Active', reason: 'verified_subscription_shadow', subscriptionId: versionId,
      planVersionId: versionId, planTitle: 'Historical plan', startsAtUtc: '2026-12-28T00:00:00Z', endsAtUtc: '2027-01-28T00:00:00Z',
      hasCommercialEntitlement: true, moduleCodes: ['synthetic'], capabilities: [
        { code: 'synthetic-feature', booleanValue: false, integerValue: null, isUnlimited: false, modes: [] },
        { code: 'synthetic-modes', booleanValue: null, integerValue: null, isUnlimited: false, modes: ['basic'] },
        { code: 'synthetic-quota', booleanValue: null, integerValue: 9007199254740992, isUnlimited: false, modes: [] },
      ] };
    service.currentSubscription(service.context()!).subscribe(row => {
      expect(row.status).toBe('Active'); expect(row.endsAtUtc).toBe(current.endsAtUtc);
      expect(row.planTitle).toBe('Historical plan');
      expect(row.moduleCodes).toEqual(['synthetic']);
      expect(row.features).toEqual([
        { code: 'synthetic-feature', enabled: false, modes: [] },
        { code: 'synthetic-modes', enabled: null, modes: ['basic'] },
      ]);
      expect(row.quotaCodes).toEqual(['synthetic-quota']);
      expect(row).not.toHaveProperty('capabilities');
    });
    http.expectOne({ method: 'GET', url: endpoint }).flush(current);
    service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(endpoint).flush({ ...current, hasCommercialEntitlement: false });
    service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(endpoint).flush({ ...current, planTitle: '   ' });
    service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    actor = 'other';
    http.expectOne(endpoint).flush(current);
  });

  it('accepts a verified paid base subscription without inventing commercial access', () => {
    const endpoint = environment.apiUrl + '/tenant/workspace/subscription/me';
    const base = { status: 'Active', reason: 'verified_base_subscription', subscriptionId: versionId,
      planVersionId: versionId, planTitle: 'Base workspace', startsAtUtc: '2026-12-28T00:00:00Z',
      endsAtUtc: '2027-01-28T00:00:00Z', hasCommercialEntitlement: false, moduleCodes: [], capabilities: [] };
    service.currentSubscription(service.context()!).subscribe(row => {
      expect(row.status).toBe('Active');
      expect(row.hasCommercialEntitlement).toBe(false);
      expect(row.moduleCodes).toEqual([]);
      expect(row.quotaCodes).toEqual([]);
      expect(usageForSubscription(row, { status: 'Active', reason: base.reason, subscriptionId: versionId, items: [] }))
        .not.toBeNull();
    });
    http.expectOne(endpoint).flush(base);
    for (const bad of [
      { ...base, hasCommercialEntitlement: true },
      { ...base, moduleCodes: ['synthetic'] },
      { ...base, reason: 'verified_subscription_shadow' },
      { ...base, capabilities: [{ code: 'synthetic-feature', booleanValue: true, integerValue: null, isUnlimited: false, modes: [] }] },
    ]) {
      service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
      http.expectOne(endpoint).flush(bad);
    }
  });

  it('accepts only a well-formed server-confirmed expired period and denies reads without PAGE', () => {
    const endpoint = environment.apiUrl + '/tenant/workspace/subscription/me';
    const expired = { status: 'Inactive', reason: 'subscription_expired', subscriptionId: versionId,
      planVersionId: versionId, planTitle: 'Historical plan', startsAtUtc: '2026-11-28T00:00:00Z', endsAtUtc: '2026-12-28T00:00:00Z',
      hasCommercialEntitlement: false, moduleCodes: [], capabilities: [] };
    service.currentSubscription(service.context()!).subscribe(row => expect(row.reason).toBe('subscription_expired'));
    http.expectOne(endpoint).flush(expired);
    service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(endpoint).flush({ ...expired, subscriptionId: null, planVersionId: null,
      startsAtUtc: null, endsAtUtc: null });
    allowed = false;
    service.currentSubscription(service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(endpoint);
  });

  it('reads exact meter strings, unlimited and unavailable counts without treating null as zero', () => {
    const endpoint = environment.apiUrl + '/tenant/workspace/subscription/usage';
    const measured: CapabilityUsage = { code: 'synthetic-quota', kind: 'PeriodQuota', state: 'Measured',
      isUnlimited: false, limit: '9223372036854775807', currentUsage: '9007199254740993',
      remaining: '9214364837600034814', periodStartUtc: '2026-12-28T00:00:00Z',
      periodEndUtc: '2027-01-28T00:00:00Z', periodCadence: 'SubscriptionTerm', overLimit: false };
    const unlimited: CapabilityUsage = { ...measured, code: 'synthetic-unlimited', isUnlimited: true,
      limit: null, remaining: null };
    const count: CapabilityUsage = { ...measured, code: 'synthetic-count', kind: 'CountLimit',
      state: 'DomainCountUnavailable', limit: '10', currentUsage: null, remaining: null,
      periodStartUtc: null, periodEndUtc: null, periodCadence: null };
    const projection: UsageProjection = { status: 'Active', reason: 'authoritative_current_usage',
      subscriptionId: versionId, items: [measured, unlimited, count] };
    const current: SubscriptionSnapshot = { status: 'Active', reason: 'verified_subscription_shadow',
      subscriptionId: versionId, planVersionId: versionId, planTitle: 'Historical plan', startsAtUtc: measured.periodStartUtc,
      endsAtUtc: measured.periodEndUtc, hasCommercialEntitlement: true, moduleCodes: ['synthetic'],
      features: [], quotaCodes: projection.items.map(x => x.code) };
    service.usage(service.context()!).subscribe(row => {
      expect(row).toEqual(projection);
      expect(usageForSubscription(current, row)).toEqual(row);
      expect(usageForSubscription({ ...current, subscriptionId: tenant }, row)).toBeNull();
      expect(usageForSubscription({ ...current, quotaCodes: ['synthetic-quota'] }, row)).toBeNull();
    });
    http.expectOne({ method: 'GET', url: endpoint }).flush(projection);
    for (const bad of [
      { ...measured, currentUsage: 9007199254740992 },
      { ...measured, remaining: '0' },
      { ...count, currentUsage: '0' },
      { ...unlimited, remaining: '0' },
      { ...measured, limit: '9223372036854775808' },
    ]) {
      service.usage(service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
      http.expectOne(endpoint).flush({ ...projection, items: [bad] });
    }
    service.usage(service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    actor = 'other';
    http.expectOne(endpoint).flush(projection);
    allowed = false;
    service.usage(service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(endpoint);
  });

  it('pages historical orders with recorded title and settlement, without payment reference', () => {
    const { settlementReference: _reference, ...base } = order;
    const row = { ...base, planTitle: 'Historical plan', status: 'Settled', settlementKind: 'PaymentCode',
      settledAtUtc: order.quotedAtUtc };
    const page = { pageNumber: 2, totalCount: 57, totalPages: 6, data: [row] };
    const endpoint = url + '/history';
    const match = (req: import('@angular/common/http').HttpRequest<unknown>) =>
      req.url === endpoint && req.params.get('pageNumber') === '2' && req.params.get('pageSize') === '10';
    service.history(service.context()!, 2, 10).subscribe(result => expect(result).toEqual(page));
    http.expectOne(match).flush(page);
    for (const bad of [
      { ...page, pageNumber: 1 },
      { ...page, totalPages: 1 },
      { ...page, data: [row, row] },
      { ...page, data: [{ ...row, tenantId: versionId }] },
      { ...page, data: [{ ...row, planTitle: '' }] },
      { ...page, data: [{ ...row, settlementReference: 'not-for-history' }] },
    ]) {
      service.history(service.context()!, 2, 10).subscribe({ error: err => expect(err.status).toBe(502) });
      http.expectOne(match).flush(bad);
    }
    service.history(service.context()!, 1, 51).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectNone(req => req.url === endpoint);
    service.history(service.context()!, 2, 10).subscribe({ error: err => expect(err.status).toBe(403) });
    actor = 'other';
    http.expectOne(match).flush(page);
    allowed = false;
    service.history(service.context()!, 2, 10).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(req => req.url === endpoint);
  });

  it('matches only the original plan and cycle against current offers without initiating an order', () => {
    const endpoint = environment.apiUrl + '/tenant/workspace/subscription/me';
    const current = { status: 'NotSubscribed', reason: 'no_active_subscription', subscriptionId: null,
      planVersionId: null, startsAtUtc: null, endsAtUtc: null, hasCommercialEntitlement: false,
      moduleCodes: [], capabilities: [], requestedPlanKey: 'live', requestedBillingCycle: 'monthly' };
    service.currentSubscription(service.context()!).subscribe(row => {
      expect(requestedOffer(row, [offer])).toBe(offer);
      expect(requestedOffer(row, [{ ...offer, cycle: 'yearly' }])).toBeNull();
      expect(requestedOffer(row, [{ ...offer, planKey: 'other' }])).toBeNull();
      expect(requestedOffer({ ...row, status: 'Pending' }, [offer])).toBeNull();
    });
    http.expectOne(endpoint).flush(current);
    http.expectNone(url);
    service.currentSubscription(service.context()!).subscribe(row => expect(requestedOffer(row, [offer])).toBeNull());
    http.expectOne(endpoint).flush({ ...current, requestedBillingCycle: 'invalid' });
  });

  it('only quotes versioned positive IRR offers and sends selection, not amount or tenant', () => {
    service.offers(service.context()!).subscribe(result => expect(result).toEqual([offer]));
    http.expectOne(environment.apiUrl + '/public/plans').flush([
      { code: 'live', versionId, title: 'Plan', features: [], prices: [
        { billingCycle: 'monthly', currency: 'IRR', amount: 12000 },
        { billingCycle: 'yearly', currency: 'IRR', amount: 0 }] },
    ]);
    const key = 'synthetic-request-0001';
    service.create(offer, service.context()!, key).subscribe(result => expect(result).toEqual(order));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ planVersionId: versionId, billingCycle: 'monthly', idempotencyKey: key });
    expect(csrf).toBe(1);
    req.flush({ ok: true, code: 'created_pending', order, subscriptionId: null });
  });
  it('sends an optional coupon without price, accepts a settled zero-total receipt', () => {
    const key = 'synthetic-request-0002', coupon = 'A'.repeat(24);
    const settled = { ...order, status: 'Settled', netAmount: 0, discountAmount: 12000,
      settlementKind: 'ZeroTotalCoupon', settledAtUtc: '2026-12-28T00:00:00Z' };
    service.create(offer, service.context()!, key, coupon).subscribe(row => expect(row).toEqual(settled));
    const req = http.expectOne(url);
    expect(req.request.body).toEqual({ planVersionId: versionId, billingCycle: 'monthly', idempotencyKey: key, couponCode: coupon });
    req.flush({ ok: true, code: 'zero_total_settled_and_activated', order: settled, subscriptionId: versionId });
  });
  it('cancels the exact unpaid order with fresh ACTION, CSRF and no body authority', () => {
    const endpoint = url + '/' + order.id + '/cancel';
    const cancelled = { ...order, status: 'Cancelled' };
    service.cancel(order, service.context()!).subscribe(row => expect(row).toEqual(cancelled));
    const req = http.expectOne({ method: 'POST', url: endpoint });
    expect(req.request.body).toEqual({});
    expect(csrf).toBe(1);
    req.flush({ ok: true, code: 'order_cancelled', order: cancelled, subscriptionId: null });

    service.cancel(order, service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(endpoint).flush({ ok: true, code: 'order_cancelled', order: { ...cancelled, status: 'Pending' }, subscriptionId: null });
    service.cancel(order, service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(endpoint).flush({ ok: true, code: 'already_cancelled', order: { ...cancelled, netAmount: 0 }, subscriptionId: null });
    service.cancel({ ...order, status: 'Settled', settledAtUtc: order.quotedAtUtc, settlementKind: 'ExternalManual' },
      service.context()!).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectNone(endpoint);
    cancelAllowed = false;
    service.cancel(order, service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(endpoint);
    cancelAllowed = true; afterRefresh = false;
    service.cancel(order, service.context()!).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(endpoint);
  });

  it('redeems only against the existing pending order with code-only body and fresh CSRF', () => {
    const code = 'PAY-' + 'A'.repeat(32);
    const settled = { ...order, status: 'Settled', settlementKind: 'PaymentCode', settledAtUtc: '2026-12-28T00:00:00Z' };
    service.redeemPaymentCode(order, service.context()!, code).subscribe(row => expect(row).toEqual(settled));
    const req = http.expectOne(url + '/' + order.id + '/redeem-payment-code');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code });
    expect(csrf).toBe(1);
    req.flush({ ok: true, code: 'payment_code_settled_and_activated', order: settled, subscriptionId: versionId });
  });
  it('rejects mismatched redemption and code types, and blocks revoked permissions', () => {
    const code = 'PAY-' + 'A'.repeat(32), path = url + '/' + order.id + '/redeem-payment-code';
    service.redeemPaymentCode(order, service.context()!, 'A'.repeat(24)).subscribe({ error: err => expect(err.status).toBe(502) });
    service.create(offer, service.context()!, 'synthetic-request-0003', code).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectNone(path); http.expectNone(url);
    service.redeemPaymentCode(order, service.context()!, code).subscribe({ error: err => expect(err.status).toBe(502) });
    http.expectOne(path).flush({ ok: true, subscriptionId: versionId, order: { ...order, id: versionId,
      status: 'Settled', settlementKind: 'PaymentCode', settledAtUtc: '2026-12-28T00:00:00Z' } });
    afterRefresh = false;
    service.redeemPaymentCode(order, service.context()!, code).subscribe({ error: err => expect(err.status).toBe(403) });
    http.expectNone(path);
  });
  it('rejects foreign results and stale actor responses', () => {
    let code = 0;
    service.orders(service.context()!).subscribe({ error: err => code = err.status });
    http.expectOne(url).flush([{ ...order, tenantId: versionId }]);
    expect(code).toBe(502);
    service.orders(service.context()!).subscribe({ error: err => code = err.status });
    actor = 'other';
    http.expectOne(url).flush([order]);
    expect(code).toBe(403);
  });
  it('does not send a mutation when the refreshed action is revoked', () => {
    afterRefresh = false;
    service.create(offer, service.context()!, 'synthetic-request-0001').subscribe({ error: err => expect(err.status).toBe(403) });
    expect(csrf).toBe(0);
    http.expectNone(url);
  });
});
