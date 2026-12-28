import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type BillingCycle = 'monthly' | 'yearly';

export interface CheckoutPlan {
    key: string;
    title: string;
    subtitle: string;
    monthlyPrice: number | null;
    yearlyPrice: number | null;
    badge: string | null;
    features: string[];
}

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
interface PublicPlanCard {
    code: string;
    title: string;
    subtitle: string | null;
    badge: string | null;
    prices: { billingCycle: string; currency: string; amount: number }[];
    features: { title: string }[];
}

@Injectable({ providedIn: 'root' })
export class SignupCheckoutService {
    private readonly http = inject(HttpClient);

    listPlans(): Observable<CheckoutPlan[]> {
        return this.http.get<PublicPlanCard[]>(environment.apiUrl + '/public/plans').pipe(map(cards =>
            cards.map(card => {
                const price = (cycle: BillingCycle): number | null => {
                    const value = card.prices.find(x => x.billingCycle === cycle && x.currency === 'IRR')?.amount;
                    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
                };
                return { key: card.code, title: card.title, subtitle: card.subtitle ?? '',
                    badge: card.badge, monthlyPrice: price('monthly'), yearlyPrice: price('yearly'),
                    features: card.features.map(x => x.title) };
            }).filter(card => card.monthlyPrice !== null || card.yearlyPrice !== null)
        ));
    }

    startCheckout(payload: SignupCheckoutPayload): Observable<SignupCheckoutResponse> {
        return this.http.post<SignupCheckoutResponse>(environment.apiUrl + '/public/signup/checkout', payload);
    }
}
