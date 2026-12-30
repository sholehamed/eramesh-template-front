import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

const titles = { success: 'موفق', warning: 'هشدار', error: 'خطا' } as const;

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly bar = inject(MatSnackBar);

  show(kind: keyof typeof titles, message: string): void {
    this.bar.open(titles[kind] + ' — ' + message, 'بستن', {
      direction: 'rtl',
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['app-feedback', 'feedback-' + kind],
      politeness: kind === 'error' ? 'assertive' : 'polite',
      duration: kind === 'success' ? 4500 : 0,
    });
  }
}
