import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { PlanCardComponent } from '../../../../../shared/components/plan-card/plan-card.component';
import { finalize } from 'rxjs';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';
import { ProductConfigurationService } from '../../../../../shared/services/product-configuration.service';
import { CheckoutPlan, PublicPlanCatalogService } from '../../../public-plan-catalog.service';

@Component({
    selector: 'app-plans',
    imports: [MatCardModule, MatButtonModule, PlanCardComponent],
    templateUrl: './plans.component.html',
    styleUrl: './plans.component.scss'
})
export class PlansComponent {
    readonly themeService = inject(CustomizerSettingsService);
    readonly product = inject(ProductConfigurationService);
    private readonly catalog = inject(PublicPlanCatalogService);
    private readonly destroyRef = inject(DestroyRef);
    readonly plans = signal<CheckoutPlan[]>([]);
    readonly loading = signal(false);
    readonly failed = signal(false);

    constructor() { this.load(); }

    load(): void {
        if (this.loading()) return;
        this.plans.set([]);
        this.loading.set(true);
        this.failed.set(false);
        this.catalog.listPlans()
            .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
            .subscribe({ next: plans => this.plans.set(plans), error: () => this.failed.set(true) });
    }

}
