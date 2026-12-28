import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BillingCycle, CheckoutPlan, PublicPlanCatalogService } from '../public-plan-catalog.service';
export type { BillingCycle, CheckoutPlan } from '../public-plan-catalog.service';
import { environment } from '../../../../environments/environment';

export interface SignupCheckoutPayload {
    planKey: string;
    billingCycle: BillingCycle;
    promoCode: string | null;

    tenant: {
        name: string;
        slug: string;
        culture: string;
        timezone: string;
        currency: string;
    };

    businessProfile: {
        displayName: string;
        activityType: string;
        phone: string | null;
        city: string;
        address: string;
        postalCode: string | null;
        instagram: string | null;
    };

    owner: {
        firstName: string;
        lastName: string;
        mobile: string;
        email: string;
        password: string;
    };

    branch: {
        name: string;
        phone: string;
        city: string;
        address: string;
    } | null;

    acceptTerms: boolean;
    acceptPrivacy: boolean;
    captchaToken: string;
    captchaCode: string;
}

export interface SignupCheckoutResponse {
    tenantId: string;
    ownerUserId: string;
    mainBranchId: string;
    slug: string;
    accountUsername: string;
    planStatus: 'pending_activation';
}
@Injectable({ providedIn: 'root' })
export class SignupCheckoutService {
    private readonly http = inject(HttpClient);

    private readonly catalog = inject(PublicPlanCatalogService);

    listPlans(): Observable<CheckoutPlan[]> {
        return this.catalog.listPlans();
    }

    startCheckout(payload: SignupCheckoutPayload): Observable<SignupCheckoutResponse> {
        return this.http.post<SignupCheckoutResponse>(environment.apiUrl + '/public/signup/checkout', payload);
    }
}
