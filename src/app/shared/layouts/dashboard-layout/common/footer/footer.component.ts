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
    readonly currentYear = panelYear(new Date());

}

export function panelYear(date: Date): string {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        year: 'numeric', timeZone: 'Asia/Tehran',
    }).format(date);
}
