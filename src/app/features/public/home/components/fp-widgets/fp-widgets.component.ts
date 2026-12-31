import { Component, computed, signal } from '@angular/core';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';

@Component({
    selector: 'app-fp-widgets',
    imports: [],
    templateUrl: './fp-widgets.component.html',
    styleUrl: './fp-widgets.component.scss'
})
export class FpWidgetsComponent {

    readonly previous = signal(false);
    readonly days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
    readonly bookings = computed(() => this.previous()
        ? [3, 5, 4, 6, 8, 7, 2]
        : [4, 6, 5, 7, 9, 10, 3]);
    readonly total = computed(() => this.bookings().reduce((sum, n) => sum + n, 0));
    readonly peak = computed(() => this.days[this.bookings().indexOf(Math.max(...this.bookings()))]);

    constructor(
        public themeService: CustomizerSettingsService
    ) {}

}