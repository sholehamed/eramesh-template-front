import { Component, afterNextRender, afterRenderEffect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DOCUMENT } from '@angular/common';
import { ContactAvailabilityService } from '../../../shared/services/contact-availability.service';
import { FpContactComponent } from './components/fp-contact/fp-contact.component';
import { FpBannerComponent } from './components/fp-banner/fp-banner.component';
import { FpCtaComponent } from './components/fp-cta/fp-cta.component';
import { FpFaqComponent } from './components/fp-faq/fp-faq.component';
import { FpKeyFeaturesComponent } from './components/fp-key-features/fp-key-features.component';
import { FpTestimonialsComponent } from './components/fp-testimonials/fp-testimonials.component';
import { FpWidgetsComponent } from './components/fp-widgets/fp-widgets.component';
import { PlansComponent } from './components/Plans/plans.component';


@Component({
    selector: 'app-home',
    imports: [FpContactComponent, FpBannerComponent, FpKeyFeaturesComponent,PlansComponent, FpWidgetsComponent, FpTestimonialsComponent, FpFaqComponent, FpCtaComponent],
    templateUrl: './home.component.html',
    styleUrl: './home.component.scss'
})
export class HomeComponent {
    readonly contact = inject(ContactAvailabilityService);
    constructor() {
        const route = inject(ActivatedRoute);
        const document = inject(DOCUMENT);
        afterRenderEffect(() => {
            const available = this.contact.available();
            if (available !== null && route.snapshot.fragment === 'contact') {
                document.getElementById(available ? 'contact' : 'faq')?.scrollIntoView();
            }
        });
        // A direct link may arrive before the lazy landing page has rendered.
        afterNextRender(() => {
            const fragment = route.snapshot.fragment;
            if (fragment && ['features', 'overview', 'audiences', 'pricing', 'faq'].includes(fragment)) {
                document.getElementById(fragment)?.scrollIntoView();
            }
        });
    }
}
