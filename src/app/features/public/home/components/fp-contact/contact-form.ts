import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';

export function normalizePhone(phone: string): string {
  return phone.trim().replace(/[ ()-]/g, '').replace(/[۰-۹٠-٩]/g, digit =>
    String(digit.charCodeAt(0) - (digit >= '۰' ? 1776 : 1632)));
}

const requiredText: ValidatorFn = c => c.value?.trim() ? null : { required: true };
const singleLine: ValidatorFn = c =>
  Array.from(String(c.value)).some(ch => {
    const n = ch.charCodeAt(0);
    return n < 32 || (n >= 127 && n <= 159);
  }) ? { controlCharacter: true } : null;

const email: ValidatorFn = c => !c.value.trim() || /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(c.value.trim())
  ? null : { email: true };
const phone: ValidatorFn = c => !c.value.trim() || /^\+?[0-9]{7,15}$/.test(normalizePhone(c.value))
  ? null : { phone: true };

export function createContactForm() {
  const field = (...validators: ValidatorFn[]) => new FormControl('', { nonNullable: true, validators });
  const contactEmail = field(Validators.maxLength(254), singleLine, email);
  const contactPhone = field(Validators.maxLength(32), singleLine, phone);
  return new FormGroup({
    contactName: field(requiredText, singleLine, Validators.maxLength(100)),
    contactEmail,
    contactPhone,
    contactMessage: field(requiredText, Validators.maxLength(2000),
      c => c.value.includes('\0') ? { controlCharacter: true } : null),
  }, { validators: () => contactEmail.value.trim() || contactPhone.value.trim()
    ? null : { contactRequired: true } });
}
