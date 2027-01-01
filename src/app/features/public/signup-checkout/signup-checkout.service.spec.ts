import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SignupCheckoutPayload, SignupCheckoutService, workspaceLoginUrl } from './signup-checkout.service';

describe('SignupCheckoutService', () => {
    let service: SignupCheckoutService, http: HttpTestingController;
    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(SignupCheckoutService);
        http = TestBed.inject(HttpTestingController);
    });
    afterEach(() => http.verify());

    it('uses only published IRR offers without inventing a missing cycle', () => {
        service.listPlans().subscribe(plans => {
            expect(plans.length).toBe(1);
            expect(plans[0].key).toBe('live');
            expect(plans[0].monthlyPrice).toBe(1200);
            expect(plans[0].yearlyPrice).toBeNull();
        });
        http.expectOne({ method: 'GET', url: '/api/public/plans' }).flush([
            { code: 'live', title: 'Live', subtitle: null, badge: null, features: [],
                prices: [{ billingCycle: 'monthly', currency: 'IRR', amount: 1200 },
                         { billingCycle: 'yearly', currency: 'USD', amount: 1 }] },
            { code: 'foreign', title: 'Foreign', features: [],
                prices: [{ billingCycle: 'monthly', currency: 'USD', amount: 1 }] },
            ...[0, -1, 1.5, 1_000_000_000_001].map(amount => ({
                code: 'invalid-' + amount, title: 'Invalid', features: [],
                prices: [{ billingCycle: 'monthly', currency: 'IRR', amount }]
            }))
        ]);
    });

    it('constructs the login URL using only a valid workspace slug and configured hostname', () => {
        expect(workspaceLoginUrl('demo-salon', 'example.test')).toBe(
            'https://demo-salon.example.test/bff/auth/login?login_context=tenant&returnUrl=%2Fdashboard%2Fsubscription');
        const url = new URL(workspaceLoginUrl('demo-salon', 'example.test')!);
        expect(url.searchParams.get('returnUrl')).toBe('/dashboard/subscription');
        expect(url.searchParams.get('login_context')).toBe('tenant');
        expect(workspaceLoginUrl('demo', ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(60)].join('.'))).toBeNull();
        expect(workspaceLoginUrl('bad@slug', 'example.test')).toBeNull();
        expect(workspaceLoginUrl('demo', 'example.test@evil.test')).toBeNull();
        expect(workspaceLoginUrl('demo', 'https://example.test')).toBeNull();
        expect(workspaceLoginUrl('demo', 'example.test/path')).toBeNull();
    });

    it('posts the actual provisioning request and does not manufacture success', () => {
        const payload: SignupCheckoutPayload = {
            planKey: 'live', billingCycle: 'monthly', promoCode: null,
            tenant: { name: 'Test', slug: 'test', culture: 'fa-IR', timezone: 'Asia/Tehran', currency: 'IRR' },
            businessProfile: { displayName: 'Test', activityType: 'other', phone: null, city: 'Test',
                address: 'Test', postalCode: null, instagram: null },
            owner: { firstName: 'Test', lastName: 'Owner', mobile: '09120000000', email: 'test@example.test',
                password: 'synthetic-only' },
            branch: null, acceptTerms: true, acceptPrivacy: true, captchaToken: 'test-token', captchaCode: 'test'
        };
        let success = false;
        service.startCheckout(payload).subscribe({ next: () => success = true, error: err => expect(err.status).toBe(409) });
        const request = http.expectOne({ method: 'POST', url: '/api/public/signup/checkout' });
        expect(request.request.body).toEqual(payload);
        expect(success).toBe(false);
        request.flush({ code: 'signup_conflict' }, { status: 409, statusText: 'Conflict' });
        expect(success).toBe(false);
    });
});
