import { Component, afterNextRender, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DOCUMENT } from '@angular/common';
import { FpBannerComponent } from './components/fp-banner/fp-banner.component';
import { FpCtaComponent } from './components/fp-cta/fp-cta.component';
import { FpFaqComponent } from './components/fp-faq/fp-faq.component';
import { FpKeyFeaturesComponent } from './components/fp-key-features/fp-key-features.component';
import { FpTestimonialsComponent } from './components/fp-testimonials/fp-testimonials.component';
import { FpWidgetsComponent } from './components/fp-widgets/fp-widgets.component';
import { PlansComponent } from './components/Plans/plans.component';


@Component({
    selector: 'app-home',
    imports: [FpBannerComponent, FpKeyFeaturesComponent,PlansComponent, FpWidgetsComponent, FpTestimonialsComponent, FpFaqComponent, FpCtaComponent],
    templateUrl: './home.component.html',
    styleUrl: './home.component.scss'
})
export class HomeComponent {
    constructor() {
        const route = inject(ActivatedRoute);
        const document = inject(DOCUMENT);
        // A direct link may arrive before the lazy landing page has rendered.
        afterNextRender(() => {
            const fragment = route.snapshot.fragment;
            if (fragment === 'contact') {
                document.getElementById('faq')?.scrollIntoView();
            } else if (fragment && ['features', 'overview', 'audiences', 'pricing', 'faq'].includes(fragment)) {
                document.getElementById(fragment)?.scrollIntoView();
            }
        });
    }
}
