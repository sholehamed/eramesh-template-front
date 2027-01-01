import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { FeedbackService } from '../../../shared/services/feedback.service';
import { PlanCreateComponent } from './plan-create.component';
import { PlanEditComponent } from './plan-edit.component';
import { PlanCatalogComponent } from './plan-catalog.component';
import { PlanCatalogBillingService } from './plan-catalog-billing.service';
import { CatalogOperation, DraftDetails, PlanCatalogService, PlanRow, publicationIssueLabel } from './plan-catalog.service';

describe('Plan authoring handoff', () => {
  const id = '11111111-2222-3333-4444-555555555555';
  const plan: PlanRow = { id: '22222222-2222-3333-4444-555555555555', code: 'base', name: 'Base',
    isActive: true, parentPlanId: null, draftVersionId: id, latestVersionNumber: 1,
    latestVersionStatus: 'Draft', publishedVersions: 0, latestPublishedVersionId: null };
  const draft: DraftDetails = { id, planId: plan.id, planCode: plan.code, versionNumber: 1,
    parentPlanVersionId: null, fingerprint: 'a'.repeat(64), eligibleCapabilities: [],
    content: { displayTitle: 'Base', displaySubtitle: null, badgeText: null, isRecommended: false,
      displayOrder: 0, moduleCodes: [], prices: [], capabilities: [], displayItems: [] } };
  const receipt: CatalogOperation = { ok: true, code: 'draft_created', id };
  const load = (canEdit = true, plans = [plan]) => ({ plans, modules: [], orders: [],
    canCreate: true, canEdit, canRevise: false, canAttest: false });

  function setup(service: object, review?: string) {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: MatDialog, useValue: {} },
      { provide: FeedbackService, useValue: { show: () => {} } },
      { provide: PlanCatalogService, useValue: service },
      { provide: PlanCatalogBillingService, useValue: { load: () => of({ canCoupons: false, canPayment: false, coupons: [], payments: [] }) } },
    ] });
    const route = TestBed.inject(ActivatedRoute);
    route.snapshot.params = { versionId: id };
    route.snapshot.queryParams = review ? { review } : {};
    return vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  }

  it('continues to the exact created draft only after the server receipt and with edit access', () => {
    const result = new Subject<CatalogOperation>();
    const create = vi.fn(() => result);
    const navigate = setup({ load: () => of(load()), create });
    const page = TestBed.createComponent(PlanCreateComponent).componentInstance;
    page.form.patchValue({ code: 'base', name: 'Base', displayTitle: 'Base' });
    page.form.markAsDirty();
    page.submit();
    page.submit();
    expect(create).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    result.next(receipt);
    expect(navigate).toHaveBeenCalledWith(['/system/plan-catalog', id, 'edit']);
    expect(page.hasPendingChanges).toBe(false);
    page.submit();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('returns to the catalog when the creator has no edit access', () => {
    const navigate = setup({ load: () => of(load(false)), create: () => of(receipt) });
    const page = TestBed.createComponent(PlanCreateComponent).componentInstance;
    page.form.patchValue({ code: 'base', name: 'Base', displayTitle: 'Base' });
    page.submit();
    expect(navigate).toHaveBeenCalledWith(['/system/plan-catalog']);
  });

  it('does not continue on a failed create', () => {
    const navigate = setup({ load: () => of(load()), create: () => throwError(() => new Error('offline')) });
    const page = TestBed.createComponent(PlanCreateComponent).componentInstance;
    page.form.patchValue({ code: 'base', name: 'Base', displayTitle: 'Base' });
    page.submit();
    expect(navigate).not.toHaveBeenCalled();
    expect(page.blocked()).toBe(true);
  });

  it('reviews a saved version without writing again, but requires save for dirty changes', () => {
    const result = new Subject<CatalogOperation>();
    const save = vi.fn(() => result);
    const navigate = setup({ edit: () => of({ draft, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    page.reviewSaved();
    expect(navigate).toHaveBeenCalledWith(['/system/plan-catalog'], { queryParams: { review: id } });
    expect(save).not.toHaveBeenCalled();
    navigate.mockClear();
    page.form.controls.monthly.setValue(10000);
    page.form.markAsDirty();
    page.reviewSaved();
    expect(navigate).not.toHaveBeenCalled();
    page.submit();
    expect(save).toHaveBeenCalledWith(id, expect.objectContaining({
      prices: [{ billingCycle: 'monthly', currency: 'IRR', amount: 10000, isActive: true,
        saleStartsAtUtc: null, saleEndsAtUtc: null, updateOfferMetadata: true }],
    }), draft.fingerprint);
    expect(navigate).not.toHaveBeenCalled();
    result.next({ ok: true, id, code: 'draft_saved' });
    expect(navigate).toHaveBeenCalledWith(['/system/plan-catalog'], { queryParams: { review: id } });
    expect(page.hasPendingChanges).toBe(false);
  });

  it('allows empty cycles but prevents saving zero, fractional and oversized prices', () => {
    const save = vi.fn();
    setup({ edit: () => of({ draft, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    for (const amount of [-1, 0, 1.5, 1_000_000_000_001]) {
      page.form.controls.monthly.setValue(amount);
      expect(page.form.controls.monthly.invalid).toBe(true);
      page.submit();
    }
    expect(save).not.toHaveBeenCalled();
    for (const amount of [null, 1, 1_000_000_000_000]) {
      page.form.controls.monthly.setValue(amount);
      expect(page.form.controls.monthly.valid).toBe(true);
    }
  });

  it('keeps unsaved data during wizard navigation and never saves on intermediate form submission', () => {
    const save = vi.fn(() => new Subject<CatalogOperation>());
    setup({ edit: () => of({ draft, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    expect(page.step()).toBe('identity');
    page.form.controls.displayTitle.setValue('New title');
    page.form.markAsDirty();
    page.onWizardSubmit();
    expect(page.step()).toBe('prices');
    page.form.controls.monthly.setValue(12000);
    page.form.controls.monthlyActive.setValue(false);
    page.selectStep('display');
    page.addDisplay();
    page.changeDisplay(0, { title: 'Second', sortOrder: 20 });
    page.addDisplay();
    page.changeDisplay(1, { title: 'First', sortOrder: 10 });
    page.onWizardSubmit();
    expect(page.step()).toBe('preview');
    expect(page.previewItems().map(item => item.title)).toEqual(['First', 'Second']);
    expect(page.displayItems().map(item => item.title)).toEqual(['Second', 'First']);
    expect(page.offerStatus(page.offerCycles[0])).toBe('عرضه غیرفعال');
    expect(save).not.toHaveBeenCalled();
    page.moveStep(-1);
    expect(page.form.controls.displayTitle.value).toBe('New title');
    expect(page.form.controls.monthly.value).toBe(12000);
    expect(page.form.dirty).toBe(true);
    page.moveStep(1);
    page.onWizardSubmit();
    expect(save).toHaveBeenCalledTimes(1);
    page.moveStep(-1);
    expect(page.step()).toBe('preview');
  });

  it('renders the wizard and saves a whole IRR price typed into the actual input', () => {
    const save = vi.fn(() => new Subject<CatalogOperation>());
    setup({ edit: () => of({ draft, modules: [] }), save });
    const fixture = TestBed.createComponent(PlanEditComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const nav = Array.from(host.querySelectorAll<HTMLButtonElement>('.step-link'));
    const title = host.querySelector<HTMLInputElement>('#displayTitle')!;
    expect(nav.length).toBe(5);
    expect(nav[0].getAttribute('aria-current')).toBe('step');
    expect(title.closest('mat-card')?.hasAttribute('hidden')).toBe(false);
    nav[1].click(); fixture.detectChanges();
    expect(title.closest('mat-card')?.hasAttribute('hidden')).toBe(true);
    expect(host.querySelector('#monthly')?.closest('mat-card')?.hasAttribute('hidden')).toBe(false);
    const monthly = host.querySelector<HTMLInputElement>('#monthly')!;
    monthly.value = '1000000';
    monthly.dispatchEvent(new Event('input', { bubbles: true }));
    monthly.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.monthly.value).toBe(1000000);
    expect(fixture.componentInstance.form.controls.monthly.valid).toBe(true);
    nav[4].click(); fixture.detectChanges();
    const card = host.querySelector('app-plan-card')!;
    expect(card.querySelector('h3')?.textContent).toBe('Base');
    expect(card.querySelector('button:disabled')).not.toBeNull();
    expect(card.querySelector('a')).toBeNull();
    expect(host.querySelector('.preview-layout')?.closest('mat-card')?.hasAttribute('hidden')).toBe(false);
    nav[0].click(); fixture.detectChanges();
    expect(host.querySelector('#displayTitle')).toBe(title);
    expect(title.closest('mat-card')?.hasAttribute('hidden')).toBe(false);
    nav[4].click(); fixture.detectChanges();
    fixture.componentInstance.submit();
    expect(save).toHaveBeenCalledWith(id, expect.objectContaining({
      prices: [{ billingCycle: 'monthly', currency: 'IRR', amount: 1000000, isActive: true,
        saleStartsAtUtc: null, saleEndsAtUtc: null, updateOfferMetadata: true }],
    }), draft.fingerprint);
  });

  it('projects only valid currently offered draft prices, with inclusive start and exclusive end', () => {
    const save = vi.fn();
    setup({ edit: () => of({ draft, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    const start = '2030-01-01T10:00:00.000Z', end = '2030-02-01T10:00:00.000Z';
    page.form.patchValue({ displayTitle: '  Example  ', monthly: 10000, yearly: 100000,
      monthlyStart: start, monthlyEnd: end, yearlyActive: false });
    expect(page.previewCard(Date.parse(start) - 1).monthlyPrice).toBeNull();
    expect(page.previewCard(Date.parse(start)).monthlyPrice).toBe(10000);
    expect(page.previewCard(Date.parse(end)).monthlyPrice).toBeNull();
    expect(page.previewCard(Date.parse(start)).yearlyPrice).toBeNull();
    page.form.controls.yearlyActive.setValue(true);
    expect(page.previewCard(Date.parse(start)).yearlyPrice).toBe(100000);
    page.form.controls.yearly.setValue(1.5);
    expect(page.previewCard(Date.parse(start)).yearlyPrice).toBeNull();
    page.form.controls.monthlyEnd.setValue(start);
    expect(page.previewCard(Date.parse(start)).monthlyPrice).toBeNull();
    expect(page.previewCard().title).toBe('Example');
    expect(save).not.toHaveBeenCalled();
  });

  it('returns to the invalid step rather than silently blocking a save from preview', () => {
    const save = vi.fn();
    setup({ edit: () => of({ draft, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    page.form.markAsDirty();
    page.form.controls.monthly.setValue(0);
    page.selectStep('preview');
    page.onWizardSubmit();
    expect(page.step()).toBe('prices');
    page.form.controls.monthly.setValue(10000);
    page.form.controls.displayTitle.setValue(' ');
    page.selectStep('preview');
    page.onWizardSubmit();
    expect(page.step()).toBe('identity');
    page.form.controls.displayTitle.setValue('Base');
    page.addDisplay();
    page.selectStep('preview');
    page.onWizardSubmit();
    expect(page.step()).toBe('display');
    expect(save).not.toHaveBeenCalled();
  });

  it('hydrates existing offer metadata, rejects reversed or incomplete dates, and explicitly clears a bound', () => {
    const start = '2030-01-01T10:00:00.000Z', end = '2030-02-01T10:00:00.000Z';
    const existing: DraftDetails = { ...draft, content: { ...draft.content,
      prices: [{ billingCycle: 'yearly', currency: 'IRR', amount: 12000, isActive: false,
        saleStartsAtUtc: start, saleEndsAtUtc: end }] } };
    const save = vi.fn(() => new Subject<CatalogOperation>());
    setup({ edit: () => of({ draft: existing, modules: [] }), save });
    const page = TestBed.createComponent(PlanEditComponent).componentInstance;
    expect(page.form.controls.yearlyActive.value).toBe(false);
    expect(page.form.controls.yearlyStart.value).toBe(start);
    expect(page.form.controls.yearlyEnd.value).toBe(end);
    page.form.controls.yearlyEnd.setValue(start);
    page.submit();
    page.form.controls.yearlyEnd.setValue('');
    page.submit();
    expect(save).not.toHaveBeenCalled();
    page.clearDate('yearlyEnd');
    expect(page.form.dirty).toBe(true);
    page.submit();
    expect(save).toHaveBeenCalledWith(id, expect.objectContaining({ prices: [
      { billingCycle: 'yearly', currency: 'IRR', amount: 12000, isActive: false,
        saleStartsAtUtc: start, saleEndsAtUtc: null, updateOfferMetadata: true },
    ] }), draft.fingerprint);
  });

  it('loads the requested existing draft once, without any automatic publish', () => {
    const review = vi.fn(() => of({ draft, preview: { versionId: id, versionNumber: 1,
      fingerprint: draft.fingerprint, canPublish: false, issues: ['no_current_valid_price'], effectiveModuleCodes: [] },
      canPublish: true }));
    const publish = vi.fn();
    setup({ load: () => of(load()), review, publish }, id);
    const page = TestBed.createComponent(PlanCatalogComponent).componentInstance;
    expect(review).toHaveBeenCalledWith(id);
    expect(page.selected()?.preview.canPublish).toBe(false);
    page.publish();
    expect(publish).not.toHaveBeenCalled();
    page.load();
    expect(review).toHaveBeenCalledTimes(1);
  });

  it('does not review an arbitrary or stale version absent from the returned catalog', () => {
    const review = vi.fn();
    setup({ load: () => of(load(true, [])), review }, id);
    const page = TestBed.createComponent(PlanCatalogComponent).componentInstance;
    expect(review).not.toHaveBeenCalled();
    expect(page.notice()).toContain('پیش‌نویس');
  });

  it('separates plan management, pending orders and lazy billing while retaining the actual published and draft counts', () => {
    const published = { ...plan, id: 'published-plan', draftVersionId: null,
      latestPublishedVersionId: 'published-version', latestVersionStatus: 'Published' };
    setup({ load: () => of(load(true, [plan, published])) });
    const page = TestBed.createComponent(PlanCatalogComponent).componentInstance;
    expect(page.section()).toBe('plans');
    expect(page.codesOpened()).toBe(false);
    expect(page.publishedCount()).toBe(1);
    expect(page.draftCount()).toBe(1);
    page.selectSection('orders');
    expect(page.section()).toBe('orders');
    page.attestationForm.patchValue({ receiptReference: 'receipt-reference', paymentVerified: true });
    page.selectSection('codes');
    expect(page.codesOpened()).toBe(true);
    expect(page.attestationForm.controls.receiptReference.value).toBe('');
    page.selectSection('plans');
    expect(page.codesOpened()).toBe(true);
    page.mutation.set('confirming');
    page.selectSection('orders');
    expect(page.section()).toBe('plans');
  });

  it('renders only the chosen catalog section and keeps the single-use code visible until dismissed', () => {
    const loadCatalog = vi.fn(() => of(load()));
    setup({ load: loadCatalog });
    const fixture = TestBed.createComponent(PlanCatalogComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-grid[title="پلن‌ها"]')).not.toBeNull();
    expect(host.querySelector('app-grid[title="سفارش‌های در انتظار پرداخت"]')).toBeNull();
    expect(host.querySelector('app-plan-catalog-billing')).toBeNull();

    const nav = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.catalog-section'));
    nav()[1].click(); fixture.detectChanges();
    expect(host.querySelector('app-grid[title="پلن‌ها"]')).toBeNull();
    expect(host.querySelector('app-grid[title="سفارش‌های در انتظار پرداخت"]')).not.toBeNull();
    nav()[2].click(); fixture.detectChanges();
    expect(host.querySelector('app-grid[title="سفارش‌های در انتظار پرداخت"]')).toBeNull();
    const billing = fixture.componentInstance.billing()!;
    billing.secret.set('single-use-code');
    fixture.detectChanges();
    expect(nav().every(button => button.disabled)).toBe(true);
    fixture.componentInstance.selectSection('plans');
    fixture.componentInstance.load();
    expect(loadCatalog).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('single-use-code');
    billing.dismiss(); fixture.detectChanges();
    nav()[0].click(); fixture.detectChanges();
    expect(host.querySelector('section[aria-label="کدهای تخفیف و پرداخت"]')?.hasAttribute('hidden')).toBe(true);
    expect(fixture.componentInstance.billing()).toBe(billing);
    expect(host.textContent).not.toContain('single-use-code');
  });

  it('translates publication checks while retaining unknown diagnostic codes', () => {
    expect(publicationIssueLabel('no_current_valid_price')).toContain('قیمت معتبر');
    expect(publicationIssueLabel('new_server_code')).toContain('new_server_code');
  });
});
