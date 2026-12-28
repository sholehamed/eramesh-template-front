import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import systemRoutes from '../system.routes';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { PendingOrder, PlanCatalogService } from './plan-catalog.service';

describe('System plan catalog', () => {
  let service: PlanCatalogService, http: HttpTestingController;
  const root = '/api/system/PlanCatalog';
  const decision = (allowed: boolean) => ({ schemaVersion: 2, entries: [
    { key: 'system.plan-catalog', route: '/system/plan-catalog', type: 'PAGE', allowed },
  ] });
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlanCatalogService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('mounts the seeded page behind the exact access guard', () => {
    const route = systemRoutes[0].children?.find(x => x.path === 'plan-catalog');
    expect(route?.canActivate).toContain(systemUiAccessGuard);
    expect(route?.data?.['uiKeys']).toEqual(['system.plan-catalog']);
    const create = systemRoutes[0].children?.find(x => x.path === 'plan-catalog/create');
    expect(create?.canActivate).toContain(systemUiAccessGuard);
    expect(create?.data?.['uiKeys']).toEqual(['system.plan-catalog', 'system.plan-catalog.create']);
    expect(create?.canDeactivate?.length).toBe(1);
    const edit = systemRoutes[0].children?.find(x => x.path === 'plan-catalog/:versionId/edit');
    expect(edit?.canActivate).toContain(systemUiAccessGuard);
    expect(edit?.data?.['uiKeys']).toEqual(['system.plan-catalog', 'system.plan-catalog.edit']);
    expect(edit?.canDeactivate?.length).toBe(1);
  });

  it('reads the real catalog, modules and pending orders only after live page access', () => {
    let count = -1;
    service.load().subscribe(result => count = result.plans.length);
    http.expectNone(root);
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne({ method: 'GET', url: root }).flush([{ id: 'real' }]);
    http.expectOne({ method: 'GET', url: root + '/commercial-modules' }).flush([]);
    http.expectOne({ method: 'GET', url: root + '/orders/pending' }).flush([]);
    expect(count).toBe(1);
  });

  it('fails closed without access and never calls catalog APIs', () => {
    let failed = false;
    service.load().subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(false));
    http.expectNone(req => req.url.startsWith(root));
    expect(failed).toBe(true);
  });

  it('reads server preview without inventing publication eligibility', () => {
    let canPublish: boolean | undefined;
    service.review('draft-id').subscribe(result => canPublish = result.preview.canPublish);
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne({ method: 'GET', url: root + '/drafts/draft-id' }).flush({ id: 'draft-id', versionNumber: 1, fingerprint: 'a'.repeat(64) });
    http.expectOne({ method: 'GET', url: root + '/drafts/draft-id/preview' }).flush({
      versionId: 'draft-id', versionNumber: 1, fingerprint: 'a'.repeat(64), canPublish: false, issues: ['no_commercial_module'],
    });
    expect(canPublish).toBe(false);
  });

  it('rejects mismatched review versions', () => {
    let failed = false;
    service.review('draft-id').subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne(root + '/drafts/draft-id').flush({ id: 'draft-id', versionNumber: 1 });
    http.expectOne(root + '/drafts/draft-id/preview').flush({ versionId: 'different', versionNumber: 1 });
    expect(failed).toBe(true);
  });
  const order: PendingOrder = {
    id: '11111111-2222-3333-4444-555555555555', tenantId: '22222222-2222-3333-4444-555555555555',
    planVersionId: '33333333-2222-3333-4444-555555555555', status: 'Pending', billingCycle: 'monthly',
    currency: 'IRR', grossAmount: 12000, discountAmount: 2000, netAmount: 10000, quotedAtUtc: '2026-12-28T00:00:00Z',
  };
  const attestDecision = (allowed: boolean) => ({ schemaVersion: 2, entries: [
    ...decision(true).entries,
    { key: 'system.plan-catalog.action.attest-external', type: 'ACTION', allowed },
  ] });
  const attestation = { receiptReference: 'synthetic-receipt-123', paymentVerified: true };
  const settlement = { ok: true, code: 'settled_and_activated', subscriptionId: order.planVersionId,
    order: { ...order, status: 'Settled', settlementKind: 'ExternalManual',
      settlementReference: attestation.receiptReference, settledAtUtc: '2026-12-28T00:01:00Z' } };

  it('attests the exact pending order after fresh ACTION, sending only evidence and explicit confirmation', () => {
    let success = false;
    service.attestExternal(order, attestation).subscribe(() => success = true);
    http.expectOne('/api/system/UiAccess/me').flush(attestDecision(true));
    const post = http.expectOne({ method: 'POST', url: root + '/orders/' + order.id + '/confirm-external' });
    expect(post.request.body).toEqual(attestation);
    post.flush(settlement);
    expect(success).toBe(true);
  });

  it('does not send an attestation without explicit verification, valid order or live permission', () => {
    service.attestExternal(order, { ...attestation, paymentVerified: false }).subscribe({ error: err => expect(err.message).toBe('invalid_attestation') });
    service.attestExternal({ ...order, netAmount: 0 }, attestation).subscribe({ error: err => expect(err.message).toBe('invalid_attestation') });
    http.expectNone('/api/system/UiAccess/me');
    service.attestExternal(order, attestation).subscribe({ error: err => expect(err.message).toBe('access_denied') });
    http.expectOne('/api/system/UiAccess/me').flush(attestDecision(false));
    http.expectNone(req => req.method === 'POST');
  });

  it('rejects a foreign or mismatched settlement receipt', () => {
    let failed = false;
    service.attestExternal(order, attestation).subscribe({ error: err => failed = err.message === 'invalid_receipt' });
    http.expectOne('/api/system/UiAccess/me').flush(attestDecision(true));
    http.expectOne(root + '/orders/' + order.id + '/confirm-external').flush({ ...settlement,
      order: { ...settlement.order, tenantId: order.id } });
    expect(failed).toBe(true);
  });

  it('only posts a draft after fresh parent and create PAGE decisions', () => {
    const input = { code: 'solo', name: 'Solo', description: null, displayTitle: 'Solo',
      displaySubtitle: null, parentPlanVersionId: null };
    let id: string | null = null;
    service.create(input).subscribe(result => id = result.id);
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries,
      { key: 'system.plan-catalog.create', type: 'PAGE', allowed: true, route: '/system/plan-catalog/create' },
    ] });
    const post = http.expectOne({ method: 'POST', url: root });
    expect(post.request.body).toEqual(input);
    post.flush({ ok: true, code: 'draft_created', id: 'real-draft' });
    expect(id).toBe('real-draft');
  });

  it('does not post when create PAGE is missing', () => {
    let failed = false;
    service.create({ code: 'solo', name: 'Solo', description: null, displayTitle: 'Solo',
      displaySubtitle: null, parentPlanVersionId: null }).subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectNone(req => req.method === 'POST');
    expect(failed).toBe(true);
  });
  it('saves only with fresh edit PAGE and previously read fingerprint', () => {
    const fingerprint = 'a'.repeat(64);
    const input = { displayTitle: 'Draft', displaySubtitle: null, badgeText: null, isRecommended: false,
      displayOrder: 0, prices: [], moduleCodes: [], capabilities: [], displayItems: [] };
    let saved = false;
    service.save('draft-id', input, fingerprint).subscribe(() => saved = true);
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries, { key: 'system.plan-catalog.edit', type: 'PAGE', allowed: true },
    ] });
    const request = http.expectOne({ method: 'PUT', url: root + '/drafts/draft-id' });
    expect(request.request.body).toEqual({ ...input, expectedFingerprint: fingerprint });
    request.flush({ ok: true, code: 'draft_saved', id: 'draft-id' });
    expect(saved).toBe(true);
  });

  it('fails closed when the editor decision is missing', () => {
    const input = { displayTitle: 'Draft', displaySubtitle: null, badgeText: null, isRecommended: false,
      displayOrder: 0, prices: [], moduleCodes: [], capabilities: [], displayItems: [] };
    let failed = false;
    service.save('draft-id', input, 'a'.repeat(64)).subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectNone(req => req.method === 'PUT');
    expect(failed).toBe(true);
  });
  it('rejects a review whose content and server preview fingerprints differ', () => {
    let failed = false;
    service.review('draft-id').subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne(root + '/drafts/draft-id').flush({ id: 'draft-id', versionNumber: 1, fingerprint: 'a'.repeat(64) });
    http.expectOne(root + '/drafts/draft-id/preview').flush({ versionId: 'draft-id', versionNumber: 1, fingerprint: 'b'.repeat(64) });
    expect(failed).toBe(true);
  });

  it('publishes the exact reviewed fingerprint only with fresh publish ACTION', () => {
    let success = false;
    service.publish('draft-id', 'a'.repeat(64)).subscribe(() => success = true);
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries, { key: 'system.plan-catalog.action.publish', allowed: true, type: 'ACTION' },
    ] });
    const post = http.expectOne({ method: 'POST', url: root + '/drafts/draft-id/publish' });
    expect(post.request.body).toEqual({ fingerprint: 'a'.repeat(64) });
    post.flush({ ok: true, code: 'published', id: 'draft-id' });
    expect(success).toBe(true);
  });

  it('creates a revision with fresh revision ACTION', () => {
    let success = false;
    service.revise('plan-id').subscribe(() => success = true);
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries, { key: 'system.plan-catalog.action.new-revision', allowed: true, type: 'ACTION' },
    ] });
    http.expectOne({ method: 'POST', url: root + '/plan-id/drafts' }).flush({ ok: true, code: 'revision_created', id: 'new-draft' });
    expect(success).toBe(true);
  });

  it('does not publish without a fresh ACTION decision', () => {
    let failed = false;
    service.publish('draft-id', 'a'.repeat(64)).subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectNone(req => req.method === 'POST');
    expect(failed).toBe(true);
  });
  it('loads the source-backed capability options with the draft and preserves typed values in save', () => {
    const fp = 'a'.repeat(64);
    let code = '';
    service.edit('draft-id').subscribe(result => code = result.draft.eligibleCapabilities[0].code);
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries, { key: 'system.plan-catalog.edit', type: 'PAGE', allowed: true },
    ] });
    http.expectOne(root + '/drafts/draft-id').flush({ id: 'draft-id', fingerprint: fp,
      eligibleCapabilities: [{ code: 'appointments.monthly', moduleCode: 'appointments', valueKind: 'Integer' }] });
    http.expectOne(root + '/commercial-modules').flush([]);
    expect(code).toBe('appointments.monthly');
    const input = { displayTitle: 'Draft', displaySubtitle: null, badgeText: null, isRecommended: false,
      displayOrder: 0, prices: [], moduleCodes: ['appointments'],
      capabilities: [{ code, booleanValue: null, integerValue: 0, isUnlimited: false, modes: null }],
      displayItems: [{ kind: 'Capability', code, title: 'Quota', description: null, isHighlighted: false, sortOrder: 0 }] };
    service.save('draft-id', input, fp).subscribe();
    http.expectOne('/api/system/UiAccess/me').flush({ schemaVersion: 2, entries: [
      ...decision(true).entries, { key: 'system.plan-catalog.edit', type: 'PAGE', allowed: true },
    ] });
    const request = http.expectOne({ method: 'PUT', url: root + '/drafts/draft-id' });
    expect(request.request.body).toEqual({ ...input, expectedFingerprint: fp });
    request.flush({ ok: true, code: 'draft_saved', id: 'draft-id' });
  });
});
