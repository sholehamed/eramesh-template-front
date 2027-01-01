import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { isValidPlanPrice } from '../../shared/util/plan-price';
import { environment } from '../../../environments/environment';

export type BillingCycle = 'monthly' | 'yearly';

export interface CheckoutPlan {
    key: string;
    versionId?: string;
    title: string;
    subtitle: string;
    monthlyPrice: number | null;
    yearlyPrice: number | null;
    badge: string | null;
    recommended: boolean;
    features: string[];
}

interface PublicPlanCard {
    code: string;
    versionId?: string;
    title: string;
    subtitle: string | null;
    badge: string | null;
    isRecommended: boolean;
    prices: { billingCycle: string; currency: string; amount: number }[];
    features: { title: string }[];
}

@Injectable({ providedIn: 'root' })
export class PublicPlanCatalogService {
    private readonly http = inject(HttpClient);

    listPlans(): Observable<CheckoutPlan[]> {
        return this.http.get<PublicPlanCard[]>(environment.apiUrl + '/public/plans').pipe(map(cards =>
            cards.map(card => {
                const price = (cycle: BillingCycle): number | null => {
                    const value = card.prices.find(x => x.billingCycle === cycle && x.currency === 'IRR')?.amount;
                    return isValidPlanPrice(value) ? value : null;
                };
                return { key: card.code, versionId: card.versionId, title: card.title, subtitle: card.subtitle ?? '',
                    badge: card.badge, recommended: card.isRecommended === true, monthlyPrice: price('monthly'), yearlyPrice: price('yearly'),
                    features: card.features.map(x => x.title) };
            }).filter(card => card.monthlyPrice !== null || card.yearlyPrice !== null)
        ));
    }

}
