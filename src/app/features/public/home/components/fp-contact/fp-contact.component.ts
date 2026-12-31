import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ReactiveFormsModule } from '@angular/forms';
import { CustomInputComponent } from '../../../../../shared/components/input-string.component';
import { CustomTextEreaComponent } from '../../../../../shared/components/input-text-erea.component';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';

import { createContactForm } from './contact-form';

@Component({
    selector: 'app-fp-contact',
    imports: [ReactiveFormsModule, CustomInputComponent, CustomTextEreaComponent, MatButtonModule],
    templateUrl: './fp-contact.component.html',
    styleUrl: './fp-contact.component.scss'
})
export class FpContactComponent {
    readonly contact = createContactForm();

    constructor(
        public themeService: CustomizerSettingsService
    ) {}

}