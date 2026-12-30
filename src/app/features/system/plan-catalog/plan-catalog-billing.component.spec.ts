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
