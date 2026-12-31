import { createContactForm, normalizePhone } from './contact-form';

describe('Public contact form', () => {
  it('requires a channel and checks both when supplied', () => {
    const form = createContactForm();
    form.patchValue({ contactName: 'نمونه', contactMessage: 'پیام' });
    expect(form.hasError('contactRequired')).toBe(true);
    form.patchValue({ contactPhone: '+۹۸ ۹۱۲-۳۴۵-۶۷۸۹' });
    expect(form.valid).toBe(true);
    expect(normalizePhone('۰۹١٢ ۳۴۵-۶۷۸۹')).toBe('09123456789');
    form.patchValue({ contactEmail: 'bad' });
    expect(form.valid).toBe(false);
    form.patchValue({ contactPhone: '', contactEmail: 'user@example.org' });
    expect(form.valid).toBe(true);
    form.patchValue({ contactPhone: '---' });
    expect(form.valid).toBe(false);
  });

  it('rejects whitespace and oversized messages', () => {
    const form = createContactForm();
    form.patchValue({ contactName: 'نمونه', contactEmail: 'user@example.org', contactMessage: 'x'.repeat(2000) });
    expect(form.valid).toBe(true);
    for (const contactMessage of [' ', 'x'.repeat(2001)]) {
      form.patchValue({ contactMessage });
      expect(form.valid).toBe(false);
    }
    form.reset();
    expect(form.invalid).toBe(true);
  });
});
