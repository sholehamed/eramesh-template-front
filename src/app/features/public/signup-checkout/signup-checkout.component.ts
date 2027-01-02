import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal, ViewChild } from '@angular/core';
import {
    AbstractControl,
    FormBuilder,
    ReactiveFormsModule,
    ValidationErrors,
    ValidatorFn,
    Validators
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { CaptchaComponent } from '../../../shared/components/share-captcha/share-captcha.component';
import { ProductConfigurationService } from '../../../shared/services/product-configuration.service';

import { MatButtonModule } from '@angular/material/button';
import { CustomInputComponent, CustomSelectComponent, CustomTextEreaComponent, CustomToggleComponent, CustomCheckboxComponent } from '../../../shared/components/form-components';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';

import {
    BillingCycle,
    CheckoutPlan,
    SignupCheckoutPayload,
    SignupCheckoutService,
    SignupCheckoutResponse,
    workspaceLoginUrl
} from './signup-checkout.service';

const matchFields = (first: string, second: string): ValidatorFn => {
    return (control: AbstractControl): ValidationErrors | null => {
        const a = control.get(first)?.value;
        const b = control.get(second)?.value;
        return a && b && a !== b ? { fieldsMismatch: true } : null;
    };
};

@Component({
    selector: 'app-signup-checkout',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        MatButtonModule,
        CustomInputComponent, CustomSelectComponent, CustomTextEreaComponent, CustomToggleComponent, CustomCheckboxComponent,
        LoadingButtonComponent,
        CaptchaComponent
    ],
    templateUrl: './signup-checkout.component.html',
    styleUrl: './signup-checkout.component.scss'
})
export class SignupCheckoutComponent {
    private readonly fb = inject(FormBuilder);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly checkoutService = inject(SignupCheckoutService);

    @ViewChild(CaptchaComponent) private captcha?: CaptchaComponent;

    readonly currentStep = signal(0);
    readonly submitting = signal(false);
    readonly receipt = signal<SignupCheckoutResponse | null>(null);
    readonly signupError = signal('');
    readonly catalogError = signal('');
    readonly catalogLoading = signal(true);
    readonly uncertain = signal(false);
    readonly captchaToken = signal('');
    readonly product = inject(ProductConfigurationService);

    readonly steps = [
        { title: 'انتخاب پلن', subtitle: 'پلن و دوره پرداخت' },
        { title: 'حساب مالک', subtitle: 'اطلاعات ورود و تماس' },
        { title: 'کسب‌وکار', subtitle: 'فضای کاری و شعبه' },
        { title: 'مرور و پرداخت', subtitle: 'ثبت‌نام و فعال‌سازی' }
    ];

    readonly plans = signal<CheckoutPlan[]>([]);
    readonly activityTypes = [
        { id: 'solo', name: 'متخصص مستقل' }, { id: 'salon', name: 'سالن زیبایی' },
        { id: 'studio', name: 'استودیو' }, { id: 'clinic', name: 'کلینیک زیبایی' },
        { id: 'other', name: 'سایر' }
    ];
    readonly requiredErrors = [{ type: 'required', message: 'وارد کردن این مقدار الزامی است.' },
        { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است.' }];
    readonly mobileErrors = [...this.requiredErrors, { type: 'pattern', message: 'شماره موبایل را با ۰۹ و ۱۱ رقم انگلیسی وارد کنید.' }];
    readonly emailErrors = [...this.requiredErrors, { type: 'email', message: 'نشانی ایمیل معتبر نیست.' }];
    readonly passwordErrors = [...this.requiredErrors, { type: 'minlength', message: 'رمز عبور باید حداقل ۸ نویسه باشد.' }];
    readonly slugErrors = [...this.requiredErrors, { type: 'pattern', message: 'فقط حروف کوچک انگلیسی، عدد و خط تیره.' },
        { type: 'minlength', message: 'حداقل ۳ نویسه وارد کنید.' }];
    priceFor(plan: CheckoutPlan): number | null {
        return this.billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
    }

    readonly form = this.fb.nonNullable.group({
        subscription: this.fb.nonNullable.group({
            planKey: ['', Validators.required],
            billingCycle: ['monthly' as BillingCycle, Validators.required]
        }),

        owner: this.fb.nonNullable.group(
            {
                firstName: ['', [Validators.required, Validators.maxLength(60)]],
                lastName: ['', [Validators.required, Validators.maxLength(80)]],
                mobile: ['', [Validators.required, Validators.pattern(/^09\d{9}$/)]],
                email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
                password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
                confirmPassword: ['', Validators.required]
            },
            { validators: matchFields('password', 'confirmPassword') }
        ),

        business: this.fb.nonNullable.group({
            displayName: ['', [Validators.required, Validators.maxLength(120)]],
            activityType: ['salon', Validators.required],
            phone: ['', Validators.maxLength(20)],
            city: ['', [Validators.required, Validators.maxLength(80)]],
            address: ['', [Validators.required, Validators.maxLength(400)]],
            postalCode: ['', Validators.maxLength(20)],
            instagram: ['', Validators.maxLength(80)]
        }),

        workspace: this.fb.nonNullable.group({
            slug: [
                '',
                [
                    Validators.required,
                    Validators.minLength(3),
                    Validators.maxLength(40),
                    Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
                ]
            ],
            culture: ['fa-IR', Validators.required],
            timezone: ['Asia/Tehran', Validators.required],
            currency: ['IRR', Validators.required]
        }),

        branch: this.fb.nonNullable.group({
            enabled: [false],
            name: ['شعبه اصلی'],
            branchPhone: [''],
            branchCity: [''],
            branchAddress: ['']
        }),

        legal: this.fb.nonNullable.group({
            acceptTerms: [false, Validators.requiredTrue],
            acceptPrivacy: [false, Validators.requiredTrue],
            captchaCode: ['', [Validators.required, Validators.maxLength(10)]]
        })
    });

    constructor() {
        this.loadPlans();

        this.form.controls.branch.controls.enabled.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(enabled => this.applyBranchValidators(enabled));

        this.form.controls.business.controls.displayName.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(name => {
                const branchName = this.form.controls.branch.controls.name;
                if (!branchName.dirty && name?.trim()) {
                    branchName.setValue(`شعبه اصلی ${name.trim()}`, { emitEvent: false });
                }
            });
    }

    get loginUrl(): string | null {
        const receipt = this.receipt();
        return receipt && this.product.status() === 'ready'
            ? workspaceLoginUrl(receipt.slug, this.product.config().workspaceBaseDomain) : null;
    }

    get selectedPlan(): CheckoutPlan | null {
        return this.plans().find(x => x.key === this.form.controls.subscription.controls.planKey.value) ?? null;
    }

    get billingCycle(): BillingCycle {
        return this.form.controls.subscription.controls.billingCycle.value;
    }

    get selectedPrice(): number | null {
        return this.billingCycle === 'yearly'
            ? this.selectedPlan?.yearlyPrice ?? null
            : this.selectedPlan?.monthlyPrice ?? null;
    }

    get hasBranch(): boolean {
        return this.form.controls.branch.controls.enabled.value;
    }

    selectPlan(plan: CheckoutPlan): void {
        this.form.controls.subscription.controls.planKey.setValue(plan.key);

    }

    setBillingCycle(cycle: BillingCycle): void {
        this.form.controls.subscription.controls.billingCycle.setValue(cycle);
    }

    goToStep(index: number): void {
        // Allow going backwards freely; forward movement stays validated.
        if (!this.submitting() && !this.receipt() && !this.uncertain() && index >= 0 && index <= this.currentStep()) {
            if (this.currentStep() === 3 && index !== 3) this.clearCaptcha();
            this.currentStep.set(index);
        }
    }

    next(): void {
        if (this.submitting() || this.receipt() || this.uncertain()) return;
        const step = this.currentStep();

        if (!this.validateStep(step)) {
            return;
        }

        if (step < this.steps.length - 1) {
            this.currentStep.set(step + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    previous(): void {
        if (!this.submitting() && !this.receipt() && !this.uncertain() && this.currentStep() > 0) {
            if (this.currentStep() === 3) this.clearCaptcha();
            this.currentStep.update(value => value - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    submit(): void {
        if (this.currentStep() !== 3 || this.submitting() || this.receipt() || this.uncertain() ||
            this.product.status() !== 'ready' || this.catalogLoading() || this.selectedPrice === null ||
            !this.captchaToken() || !this.validateStep(3)) return;

        this.form.markAllAsTouched();
        if (this.form.invalid) return;

        const payload = this.buildPayload();
        this.signupError.set('');
        this.submitting.set(true);
        this.checkoutService.startCheckout(payload)
            .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
            .subscribe({
                next: response => {
                    if (!response?.tenantId || !response.ownerUserId || !response.mainBranchId ||
                        response.slug !== payload.tenant.slug.trim().toLowerCase() ||
                        response.accountUsername !== payload.owner.mobile.trim() ||
                        response.planStatus !== 'pending_activation') {
                        this.markUncertain();
                        return;
                    }
                    this.receipt.set(response);
                    this.clearCaptcha();
                    this.form.controls.owner.controls.password.reset();
                    this.form.controls.owner.controls.confirmPassword.reset();
                    this.form.disable({ emitEvent: false });
                },
                error: error => {
                    this.clearCaptcha();
                    if (error?.status === 400) {
                        const errors = Object.keys(error.error?.errors ?? {});
                        if (errors.some(key => key === 'planKey' || key === 'billingCycle')) {
                            this.currentStep.set(0);
                            this.loadPlans();
                            this.signupError.set('پلن یا دوره پرداخت دیگر در دسترس نیست. از فهرست جدید انتخاب کنید.');
                        } else if (errors.some(key => key.startsWith('owner.'))) {
                            this.currentStep.set(1);
                            this.signupError.set('اطلاعات حساب مالک مورد تأیید سرور نیست. نام، شماره تماس، ایمیل و رمز عبور را بررسی کنید.');
                        } else if (errors.some(key => key === 'tenant' || key.startsWith('tenant.') ||
                            key.startsWith('businessProfile.') || key.startsWith('branch.'))) {
                            this.currentStep.set(2);
                            this.signupError.set(errors.includes('tenant.slug')
                                ? 'نشانی فضای کاری نامعتبر یا رزرو شده است. نام دیگری انتخاب کنید.'
                                : 'اطلاعات کسب‌وکار یا شعبه معتبر نیست. موارد را بررسی کنید.');
                        } else {
                            this.signupError.set('اطلاعات ثبت‌نام یا کد امنیتی معتبر نیست. کد امنیتی جدید را وارد کنید.');
                            this.captcha?.reload();
                        }
                    } else if (error?.status === 409 &&
                        ['slug_taken', 'signup_conflict'].includes(error.error?.code)) {
                        this.currentStep.set(2);
                        this.signupError.set('آدرس فضای کاری در دسترس نیست. آدرس دیگری انتخاب کنید.');
                    } else if (error?.status === 429) {
                        this.signupError.set('تعداد درخواست‌ها زیاد است. کمی صبر کنید، سپس تصویر کد امنیتی را تازه کنید.');
                    } else {
                        this.markUncertain();
                    }
                }
            });
    }

    private clearCaptcha(): void {
        this.captchaToken.set('');
        this.form.controls.legal.controls.captchaCode.reset();
    }

    private markUncertain(): void {
        this.clearCaptcha();
        this.form.controls.owner.controls.password.reset();
        this.form.controls.owner.controls.confirmPassword.reset();
        this.uncertain.set(true);
        this.form.disable({ emitEvent: false });
    }

    formatMoney(value: number | null): string {
        return value === null ? 'ناموجود' : new Intl.NumberFormat('fa-IR').format(value);
    }

    loadPlans(): void {
        this.catalogLoading.set(true);
        this.catalogError.set('');
        this.plans.set([]);
        this.checkoutService.listPlans()
            .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.catalogLoading.set(false)))
            .subscribe({
                next: plans => {
                    this.plans.set(plans);
                    const requested = this.route.snapshot.paramMap.get('plan') ?? this.route.snapshot.queryParamMap.get('plan');
                    const selected = plans.find(x => x.key === requested);
                    if (selected) {
                        this.selectPlan(selected);
                        if (this.selectedPrice === null) this.setBillingCycle(selected.monthlyPrice !== null ? 'monthly' : 'yearly');
                        const requestedCycle = this.route.snapshot.queryParamMap.get('billingCycle');
                        if (requestedCycle === 'monthly' || requestedCycle === 'yearly') {
                            this.setBillingCycle(requestedCycle);
                            if (this.selectedPrice === null)
                                this.catalogError.set('دوره پرداخت درخواستی دیگر در دسترس نیست؛ دوره دیگری انتخاب کنید.');
                        }
                    } else this.form.controls.subscription.controls.planKey.setValue('');
                    if (!plans.length) this.catalogError.set('در حال حاضر پلن قابل ثبت‌نام منتشر نشده است.');
                    else if (requested && !selected) this.catalogError.set('پلن درخواستی در دسترس نیست؛ پلن دیگری انتخاب کنید.');
                },
                error: () => this.catalogError.set('دریافت پلن‌های منتشرشده ناموفق بود. دوباره تلاش کنید.')
            });
    }

    private validateStep(step: number): boolean {
        switch (step) {
            case 0: {
                const group = this.form.controls.subscription;
                group.markAllAsTouched();
                return group.valid && this.selectedPrice !== null && !this.catalogLoading();
            }

            case 1: {
                const group = this.form.controls.owner;
                group.markAllAsTouched();
                return group.valid;
            }

            case 2: {
                this.form.controls.business.markAllAsTouched();
                this.form.controls.workspace.markAllAsTouched();

                if (this.hasBranch) {
                    this.form.controls.branch.markAllAsTouched();
                }

                return (
                    this.form.controls.business.valid &&
                    this.form.controls.workspace.valid &&
                    (!this.hasBranch || this.form.controls.branch.valid)
                );
            }

            case 3: {
                this.form.controls.legal.markAllAsTouched();
                return this.form.controls.legal.valid;
            }

            default:
                return true;
        }
    }

    private applyBranchValidators(enabled: boolean): void {
        const branch = this.form.controls.branch.controls;
        const controls = [branch.name, branch.branchPhone, branch.branchCity, branch.branchAddress];

        controls.forEach(control => {
            control.clearValidators();
        });

        if (enabled) {
            branch.name.setValidators([Validators.required, Validators.maxLength(120)]);
            branch.branchPhone.setValidators([Validators.maxLength(20)]);
            branch.branchCity.setValidators([Validators.required, Validators.maxLength(80)]);
            branch.branchAddress.setValidators([Validators.required, Validators.maxLength(400)]);
        }

        controls.forEach(control => control.updateValueAndValidity({ emitEvent: false }));
    }

    private buildPayload(): SignupCheckoutPayload {
        const raw = this.form.getRawValue();

        return {
            planKey: raw.subscription.planKey,
            billingCycle: raw.subscription.billingCycle,
            promoCode: null, // Compatibility field; codes are entered only in authenticated checkout.

            tenant: {
                name: raw.business.displayName,
                slug: raw.workspace.slug,
                culture: raw.workspace.culture,
                timezone: raw.workspace.timezone,
                currency: raw.workspace.currency
            },

            businessProfile: {
                displayName: raw.business.displayName,
                activityType: raw.business.activityType,
                phone: raw.business.phone || null,
                city: raw.business.city,
                address: raw.business.address,
                postalCode: raw.business.postalCode || null,
                instagram: raw.business.instagram || null
            },

            owner: {
                firstName: raw.owner.firstName,
                lastName: raw.owner.lastName,
                mobile: raw.owner.mobile,
                email: raw.owner.email,
                password: raw.owner.password
            },

            branch: raw.branch.enabled
                ? {
                      name: raw.branch.name,
                      phone: raw.branch.branchPhone,
                      city: raw.branch.branchCity,
                      address: raw.branch.branchAddress
                  }
                : null,

            acceptTerms: raw.legal.acceptTerms,
            acceptPrivacy: raw.legal.acceptPrivacy,
            captchaToken: this.captchaToken(),
            captchaCode: raw.legal.captchaCode
        };
    }
}
