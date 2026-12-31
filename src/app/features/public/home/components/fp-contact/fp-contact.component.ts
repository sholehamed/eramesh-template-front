import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, exhaustMap, finalize, of, tap } from 'rxjs';
import { CustomInputComponent, CustomTextEreaComponent } from '../../../../../shared/components/form-components';
import { LoadingButtonComponent } from '../../../../../shared/components/loading-button.component';
import { createContactForm } from './contact-form';
import { ContactService } from './contact.service';

@Component({
  selector: 'app-fp-contact',
  imports: [ReactiveFormsModule, CustomInputComponent, CustomTextEreaComponent, LoadingButtonComponent],
  templateUrl: './fp-contact.component.html',
  styleUrl: './fp-contact.component.scss'
})
export class FpContactComponent {
  readonly contact = createContactForm();
  readonly sending = signal(false);
  readonly error = signal('');
  readonly sent = signal(false);
  private readonly api = inject(ContactService);
  private readonly requests = new Subject<void>();

  constructor() {
    this.requests.pipe(
      exhaustMap(() => {
        this.sending.set(true);
        const snapshot = this.contact.getRawValue();
        return this.api.submit(snapshot).pipe(
          tap(() => {
            if (JSON.stringify(this.contact.getRawValue()) === JSON.stringify(snapshot)) this.contact.reset();
            this.sent.set(true);
          }),
          catchError((e: unknown) => {
            const status = e instanceof HttpErrorResponse ? e.status : 0;
            this.error.set(status === 429 ? 'تعداد درخواست‌ها زیاد است. ۱۰ دقیقه دیگر تلاش کنید.'
              : status === 400 ? 'متن پیام و اطلاعات تماس را بررسی کنید.'
              : 'ثبت پیام تأیید نشد. متن شما در فرم باقی مانده است.');
            return of(null);
          }),
          finalize(() => this.sending.set(false)),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  submit(): void {
    if (this.sending()) return;
    this.sent.set(false);
    this.error.set('');
    this.contact.markAllAsTouched();
    if (this.contact.invalid) {
      this.error.set('نام، متن پیام و حداقل یک راه ارتباطی معتبر لازم است.');
      return;
    }
    this.requests.next();
  }
}
