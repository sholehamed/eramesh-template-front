import { Component, HostListener } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductConfigurationService } from '../../../../services/product-configuration.service';
import { CustomizerSettingsService } from '../../../../services/customizer-settings.service';

@Component({
    selector: 'app-fp-navbar',
    imports: [RouterLink],
    templateUrl: './fp-navbar.component.html',
    styleUrl: './fp-navbar.component.scss'
})
export class FpNavbarComponent {

    classApplied = false;

    toggleClass(): void { this.classApplied = !this.classApplied; }
    closeMenu(): void { this.classApplied = false; }
    toggleTheme(): void { this.themeService.toggleTheme(); }

    @HostListener('document:click', ['$event'])
    outside(event: Event): void {
        if (this.classApplied && event.target instanceof Element && !event.target.closest('app-fp-navbar')) {
            this.closeMenu();
        }
    }

    constructor(
        public themeService: CustomizerSettingsService,
        public product: ProductConfigurationService
    ) {}

}