import { ContactAvailabilityService } from '../../../../services/contact-availability.service';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductConfigurationService } from '../../../../services/product-configuration.service';
import { CustomizerSettingsService } from '../../../../services/customizer-settings.service';

@Component({
    selector: 'app-fp-footer',
    imports: [RouterLink],
    templateUrl: './fp-footer.component.html',
    styleUrl: './fp-footer.component.scss'
})
export class FpFooterComponent {
    readonly contact = inject(ContactAvailabilityService);
    currentYear = new Date().getFullYear();
    constructor(
        public themeService: CustomizerSettingsService,
        public product: ProductConfigurationService
    ) {}

}