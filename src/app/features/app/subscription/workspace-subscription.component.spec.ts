import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { WorkspaceSubscriptionComponent } from './workspace-subscription.component';
import { OrderOffer, PlanOrder, SubscriptionSnapshot, WorkspaceSubscriptionService } from './workspace-subscription.service';

describe('Workspace checkout presentation', () => {
    const offer: OrderOffer = { versionId: 'version', planKey: 'base', title: 'Base', cycle: 'monthly', amount: 10000 };
    const pending: PlanOrder = { id: 'order', tenantId: 'tenant', planVersionId: 'version', status: 'Pending',
        billingCycle: 'monthly', currency: 'IRR', grossAmount: 10000, discountAmount: 2000, netAmount: 8000,
        quotedAtUtc: '2027-01-02T00:00:00Z', settledAtUtc: null, settlementKind: null, settlementReference: null };
    const initial: SubscriptionSnapshot = { status: 'NotSubscribed', reason: 'not_subscribed', subscriptionId: null,
        planVersionId: null, planTitle: null, startsAtUtc: null, endsAtUtc: null, hasCommercialEntitlement: false,
        moduleCodes: [], features: [], quotaCodes: [], requestedPlanKey: 'base', requestedBillingCycle: 'monthly' };
    it('applies coupon at order creation, then displays server totals and redemption, and only links to publication after active status', () => {
        let current = initial;
        let orders: PlanOrder[] = [];
        const create = vi.fn(() => {
            orders = [pending];
            return of(pending);
        });
        const pay = vi.fn(() => {
            const settled: PlanOrder = { ...pending, status: 'Settled', settlementKind: 'PaymentCode' };
            orders = [settled];
            current = { ...initial, status: 'Active', subscriptionId: 'subscription', planVersionId: 'version' };
            return of(settled);
        });
        TestBed.configureTestingModule({ providers: [
            provideRouter([]),
            { provide: TenantWorkspaceService, useValue: { allows: () => true } },
            { provide: WorkspaceSubscriptionService, useValue: {
                context: () => 'tenant', canRead: () => true, canOrder: () => true, canCancel: () => true,
                orders: () => of(orders), offers: () => of([offer]), history: () => of(null),
                currentSubscription: () => of(current), usage: () => of({ status: 'Active', reason: current.reason, subscriptionId: current.subscriptionId, items: [] }),
                create, redeemPaymentCode: pay,
            } },
        ] });
        TestBed.overrideComponent(WorkspaceSubscriptionComponent, { add: { providers: [
            { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(true) }) } },
        ] } });
        const fixture = TestBed.createComponent(WorkspaceSubscriptionComponent);
        const page = fixture.componentInstance;
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.selected-offer').textContent).toContain('Base');
        expect(fixture.nativeElement.querySelector('.publication-panel')).toBeNull();
        page.couponForm.controls.code.setValue('a'.repeat(24));
        page.create(offer);
        expect(create).toHaveBeenCalledWith(offer, 'tenant', expect.any(String), 'a'.repeat(24));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.checkout-total').textContent).toContain(page.money(8000));
        expect(fixture.nativeElement.querySelector('.publication-panel')).toBeNull();
        page.paymentForm.controls.code.setValue('PAY-' + 'A'.repeat(32));
        page.pay(pending);
        expect(pay).toHaveBeenCalledWith(pending, 'tenant', 'PAY-' + 'A'.repeat(32));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.publication-panel a').getAttribute('href')).toBe('/dashboard/business/website');
    });
});
