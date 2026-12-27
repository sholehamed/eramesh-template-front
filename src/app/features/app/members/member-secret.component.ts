import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MemberSecret } from './member-secret';

@Component({
  selector: 'app-member-secret',
  imports: [MatCardModule, MatButtonModule],
  template: `
    <mat-card class="mb-25 border-radius"><mat-card-content>
      <p>رمز موقت حساب {{ value().userName }} — فقط یک بار قابل مشاهده است.</p>
      <p dir="ltr"><code>{{ value().temporaryPassword }}</code></p>
      <p>اعتبار تا {{ value().expiryLabel }}. رمز را به صورت امن به صاحب حساب تحویل دهید.</p>
      <button mat-flat-button type="button" (click)="dismiss.emit()">بستن و پاک کردن رمز</button>
    </mat-card-content></mat-card>
  `,
})
export class MemberSecretComponent {
  readonly value = input.required<MemberSecret>();
  readonly dismiss = output<void>();
}
