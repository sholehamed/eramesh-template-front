import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { PlanCatalogBillingComponent } from './plan-catalog-billing.component';
import { PlanCatalogBillingService } from './plan-catalog-billing.service';

describe('Billing code action progress', () => {
  function setup() {
    const confirmation = new Subject<boolean>();
    const result = new Subject<string>();
    let writes = 0;
    let dialogs = 0;
    TestBed.configureTestingModule({
      imports: [PlanCatalogBillingComponent],
      providers: [
        { provide: MatDialog, useValue: {
          open: () => { dialogs++; return { afterClosed: () => confirmation }; },
        } },
        { provide: PlanCatalogBillingService, useValue: {
          load: () => of({ canCoupons: true, canPayment: true, coupons: [], payments: [] }),
          issuePayment: () => { writes++; return result; },
        } },
      ],
    });
    const page = TestBed.createComponent(PlanCatalogBillingComponent).componentInstance;
    page.paymentForm.patchValue({ title: 'نمونه', amount: 1000 });
    return { page, confirmation, result, counts: () => [dialogs, writes] };
  }

  it('shows elapsed validity across midnight and skips invalid ranges', () => {
    const { page } = setup();
    const startsAtUtc = '2030-01-01T23:55:00Z';
    const label = (endsAtUtc: string) => page.durationLabel({ startsAtUtc, endsAtUtc });
    expect(label('2030-01-02T00:05:00Z')).toBe('۱۰ دقیقه');
    expect(label('2030-01-02T23:55:00Z')).toBe('۲۴ ساعت');
    expect(label('2030-01-02T01:00:00Z')).toBe('۱ ساعت و ۵ دقیقه');
    expect(label(startsAtUtc)).toBe('');
    expect(label('')).toBe('');
  });

  it('switches between permitted code types without losing the form and locks the kind while the issued code is visible', () => {
    const { page, confirmation, result } = setup();
    expect(page.kind()).toBe('coupon');
    page.selectKind('payment');
    expect(page.kind()).toBe('payment');
    page.selectKind('coupon');
    expect(page.paymentForm.controls.title.value).toBe('نمونه');
    page.selectKind('payment');
    page.issuePayment();
    page.selectKind('coupon');
    expect(page.kind()).toBe('payment');
    confirmation.next(true);
    confirmation.complete();
    result.next('issued-code');
    result.complete();
    expect(page.secret()).toBe('issued-code');
    page.selectKind('coupon');
    expect(page.kind()).toBe('payment');
    page.dismiss();
    page.selectKind('coupon');
    expect(page.kind()).toBe('coupon');
    expect(page.secret()).toBe('');
  });

  it('releases the lock on cancellation without issuing a code', () => {
    const { page, confirmation, counts } = setup();
    page.issuePayment();
    expect(page.action()).toBe('confirming');
    confirmation.next(false);
    confirmation.complete();
    expect(page.busy()).toBe(false);
    expect(counts()).toEqual([1, 0]);
  });

  it('starts progress only after confirmation and blocks duplicate requests', () => {
    const { page, confirmation, result, counts } = setup();
    page.issuePayment();
    page.issuePayment();
    expect(counts()).toEqual([1, 0]);
    confirmation.next(true);
    confirmation.complete();
    expect(page.action()).toBe('issuePayment');
    page.issuePayment();
    expect(counts()).toEqual([1, 1]);
    result.error(new Error('offline'));
    expect(page.busy()).toBe(false);
    expect(page.secret()).toBe('');
    expect(counts()).toEqual([1, 1]);
  });
});
