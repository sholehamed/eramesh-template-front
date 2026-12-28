import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';
import { ProductConfigurationService } from '../../../../../shared/services/product-configuration.service';
import { CheckoutPlan, PublicPlanCatalogService } from '../../../public-plan-catalog.service';
import { PlansComponent } from './plans.component';

describe('PlansComponent', () => {
    let source: Subject<CheckoutPlan[]>;
    let calls: number;
    beforeEach(() => {
        source = new Subject<CheckoutPlan[]>();
        calls = 0;
        TestBed.configureTestingModule({
            imports: [PlansComponent],
            providers: [
                provideRouter([]),
                { provide: PublicPlanCatalogService, useValue: { listPlans: () => { calls++; return source; } } },
                { provide: CustomizerSettingsService, useValue: { isRTLEnabledTheme: () => true } },
                { provide: ProductConfigurationService, useValue: { config: () => ({ displayName: 'Demo' }) } }
            ]
        });
    });

    it('renders only the real offer, carries its billing cycle to signup, and never shows fake cards', () => {
        const fixture = TestBed.createComponent(PlansComponent);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('a[href*="/start"]').length).toBe(0);
        source.next([{ key: 'actual-annual', title: 'Published annual', subtitle: '',
            monthlyPrice: null, yearlyPrice: 1200, badge: null, recommended: false, features: ['Actual feature'] }]);
        source.complete();
        fixture.detectChanges();
        const links = fixture.nativeElement.querySelectorAll('a[href*="/start"]');
        expect(links.length).toBe(1);
        expect(links[0].getAttribute('href')).toContain('plan=actual-annual');
        expect(links[0].getAttribute('href')).toContain('billingCycle=yearly');
        expect(fixture.nativeElement.textContent).toContain('Actual feature');
        expect(fixture.nativeElement.textContent).not.toContain('Solo Pro');
    });

    it('shows retry without signup links on error, and an honest empty state after retry', () => {
        const fixture = TestBed.createComponent(PlansComponent);
        fixture.detectChanges();
        source.error(new Error('unavailable'));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelectorAll('a[href*="/start"]').length).toBe(0);
        source = new Subject<CheckoutPlan[]>();
        fixture.componentInstance.load();
        source.next([]);
        source.complete();
        fixture.detectChanges();
        expect(calls).toBe(2);
        expect(fixture.nativeElement.textContent).toContain('پلنی برای ثبت‌نام منتشر نشده');
    });
});
