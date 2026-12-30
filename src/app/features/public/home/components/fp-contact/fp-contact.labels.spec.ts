import { TestBed } from '@angular/core/testing';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';
import { FpContactComponent } from './fp-contact.component';

describe('Contact field labels', () => {
  it('keeps one external label for each hint, including after focus and typing', () => {
    TestBed.configureTestingModule({
      imports: [FpContactComponent],
      providers: [{ provide: CustomizerSettingsService, useValue: {
        isDarkTheme: () => true, isRTLEnabledTheme: () => true,
      } }],
    });
    const fixture = TestBed.createComponent(FpContactComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const fields = host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input, form textarea');
    expect(fields.length).toBe(4);
    fields.forEach(field => {
      expect(field.placeholder).toBeTruthy();
      expect(host.querySelectorAll('label[for="' + field.id + '"]').length).toBe(1);
      field.focus();
      field.value = 'test';
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(host.querySelector('mat-label, .mat-mdc-floating-label')).toBeNull();
    });
  });
});
