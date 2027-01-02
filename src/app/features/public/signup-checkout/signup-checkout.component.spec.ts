import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { ProductConfigurationService } from '../../../shared/services/product-configuration.service';
import { SignupCheckoutComponent } from './signup-checkout.component';
import { SignupCheckoutService } from './signup-checkout.service';

describe('Signup onboarding', () => {
    const plan = { key: 'base', title: 'Base', subtitle: '', monthlyPrice: 10000,
        yearlyPrice: null, badge: null, recommended: true, features: ['Feature'] };
    const receipt = { tenantId: 'tenant', ownerUserId: 'owner', mainBranchId: 'branch',
        slug: 'demo', accountUsername: '09120000000', planStatus: 'pending_activation' as const };
    const setup = () => {
        const submit = vi.fn(() => of(receipt));
        TestBed.configureTestingModule({ providers: [
            provideHttpClient(), provideHttpClientTesting(),
            { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({ plan: 'base' }) } } },
            { provide: ProductConfigurationService, useValue: { status: () => 'ready', config: () => ({ displayName: 'Test', workspaceBaseDomain: 'example.test' }) } },
            { provide: SignupCheckoutService, useValue: { listPlans: () => of([plan]), startCheckout: submit } },
        ] });
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        const fixture = TestBed.createComponent(SignupCheckoutComponent);
        return { fixture, page: fixture.componentInstance, submit };
    };
    it('renders the selected plan, prevents unavailable periods, and binds shared fields to their own groups', () => {
        const { fixture, page } = setup();
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Base');
        page.setBillingCycle('yearly');
        page.next();
        expect(page.currentStep()).toBe(0);
        page.setBillingCycle('monthly');
        page.next();
        fixture.detectChanges();
        const field = fixture.nativeElement.querySelector('input#firstName');
        field.value = 'آیدا';
        field.dispatchEvent(new Event('input'));
        expect(page.form.controls.owner.controls.firstName.value).toBe('آیدا');
        page.form.controls.owner.patchValue({ lastName: 'Test', mobile: '09120000000', email: 'test@example.test',
            password: 'synthetic-only', confirmPassword: 'synthetic-only' });
        page.next();
        fixture.detectChanges();
        page.form.controls.branch.controls.enabled.setValue(true);
        fixture.detectChanges();
        const branch = fixture.nativeElement.querySelector('input#branchCity');
        branch.value = 'شیراز';
        branch.dispatchEvent(new Event('input'));
        expect(page.form.controls.branch.controls.branchCity.value).toBe('شیراز');
        expect(page.form.controls.business.controls.city.value).toBe('');
    });

    const fill = (page: SignupCheckoutComponent) => {
        page.next();
        page.form.controls.owner.patchValue({ firstName: 'Test', lastName: 'Owner', mobile: '09120000000',
            email: 'test@example.test', password: 'synthetic-only', confirmPassword: 'synthetic-only' });
        page.next();
        page.form.controls.business.patchValue({ displayName: 'Test', city: 'Test', address: 'Test' });
        page.form.controls.workspace.controls.slug.setValue('demo');
        page.next();
        page.form.controls.legal.patchValue({ acceptTerms: true, acceptPrivacy: true, captchaCode: 'test' });
        page.captchaToken.set('test-token');
    };

    it('returns to the affected step for a known conflict and requires a new CAPTCHA', () => {
        const { page, submit } = setup();
        fill(page);
        submit.mockReturnValueOnce(throwError(() => ({ status: 409, error: { code: 'slug_taken' } })));
        page.submit();
        expect(page.currentStep()).toBe(2);
        expect(page.captchaToken()).toBe('');
        expect(page.form.controls.legal.controls.captchaCode.value).toBe('');
        expect(page.uncertain()).toBe(false);
        expect(page.form.controls.owner.controls.password.value).toBe('synthetic-only');
        page.next();
        page.submit();
        expect(submit).toHaveBeenCalledTimes(1);
    });

    it('refreshes the CAPTCHA after server rejection and clears the previous token during loading', () => {
        const { page, submit, fixture } = setup();
        fill(page);
        fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        const isCaptcha = (request: { url: string }) => request.url.endsWith('/system/Auth/captcha/new');
        http.expectOne(isCaptcha).flush({ token: 'initial', imageUrl: 'data:image/png;base64,AA==' });
        page.form.controls.legal.controls.captchaCode.setValue('old');
        submit.mockReturnValueOnce(throwError(() => ({ status: 400, error: { errors: { captchaCode: ['invalid'] } } })));
        page.submit();
        expect(page.captchaToken()).toBe('');
        expect(page.form.controls.legal.controls.captchaCode.value).toBe('');
        http.expectOne(isCaptcha).flush({ token: 'fresh', imageUrl: 'data:image/png;base64,AA==' });
        expect(page.captchaToken()).toBe('fresh');
    });

    it('returns to the catalog for an expired published offer', () => {
        const { page, submit } = setup();
        fill(page);
        submit.mockReturnValueOnce(throwError(() => ({ status: 400, error: { errors: { planKey: ['expired'] } } })));
        page.submit();
        expect(page.currentStep()).toBe(0);
        expect(page.captchaToken()).toBe('');
        expect(page.uncertain()).toBe(false);
    });

    it('does not repeat an ambiguous signup and clears secrets with a separate recovery screen', () => {
        const { page, submit, fixture } = setup();
        fill(page);
        submit.mockReturnValueOnce(throwError(() => ({ status: 0 })));
        page.submit();
        expect(page.uncertain()).toBe(true);
        expect(page.form.disabled).toBe(true);
        expect(page.form.controls.owner.controls.password.value).toBe('');
        expect(page.form.controls.owner.controls.confirmPassword.value).toBe('');
        expect(page.captchaToken()).toBe('');
        expect(page.loginUrl).toBeNull();
        page.submit();
        expect(submit).toHaveBeenCalledTimes(1);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('form')).toBeNull();
        expect(fixture.nativeElement.querySelector('.receipt a').getAttribute('href')).toBe('/');
        expect(fixture.nativeElement.textContent).toContain('تأیید نشده');
    });

    it('matches backend city and email limits and permits optional branch phone', () => {
        const { page } = setup();
        page.form.controls.owner.controls.email.setValue('a'.repeat(250) + '@example.test');
        expect(page.form.controls.owner.controls.email.hasError('maxlength')).toBe(true);
        page.form.controls.business.controls.city.setValue('a'.repeat(81));
        expect(page.form.controls.business.controls.city.hasError('maxlength')).toBe(true);
        page.form.controls.branch.controls.enabled.setValue(true);
        expect(page.form.controls.branch.controls.branchPhone.valid).toBe(true);
    });

    it('only links to authenticated payment after a verified provisioning receipt', () => {
        const { page, submit, fixture } = setup();
        expect(page.loginUrl).toBeNull();
        page.submit();
        expect(submit).not.toHaveBeenCalled();
        page.next();
        page.form.controls.owner.patchValue({ firstName: 'Test', lastName: 'Owner', mobile: '09120000000',
            email: 'test@example.test', password: 'synthetic-only', confirmPassword: 'synthetic-only' });
        page.next();
        page.form.controls.business.patchValue({ displayName: 'Test', city: 'Test', address: 'Test' });
        page.form.controls.workspace.controls.slug.setValue('demo');
        page.next();
        expect(page.currentStep()).toBe(3);
        page.form.controls.legal.patchValue({ acceptTerms: true, acceptPrivacy: true, captchaCode: 'test' });
        page.captchaToken.set('test-token');
        page.submit();
        expect(submit).toHaveBeenCalledWith(expect.objectContaining({ promoCode: null, planKey: 'base', billingCycle: 'monthly' }));
        expect(page.form.controls.owner.controls.password.value).toBe('');
        fixture.detectChanges();
        const link = fixture.nativeElement.querySelector('.receipt a');
        expect(new URL(link.href).searchParams.get('returnUrl')).toBe('/dashboard/subscription');
        expect(link.textContent).toContain('تکمیل پرداخت');
        expect(fixture.nativeElement.textContent).toContain('در انتظار فعال‌سازی');
    });
});
