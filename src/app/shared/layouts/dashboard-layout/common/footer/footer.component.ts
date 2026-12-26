import { ProductConfigurationService } from '../../../../services/product-configuration.service';
import { Component, inject } from '@angular/core';
import { CustomizerSettingsService } from '../../../../services/customizer-settings.service';

@Component({
    selector: 'app-footer',
    imports: [],
    templateUrl: './footer.component.html',
    styleUrl: './footer.component.scss',
        standalone: true

})
export class FooterComponent {
    readonly product = inject(ProductConfigurationService);

    themeService: CustomizerSettingsService=inject(CustomizerSettingsService);
currentYear = new Date().getFullYear();

}