import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef
} from '@angular/material/dialog';

export interface ConfirmDialogData {
  title?: string;
  message: string;
  cancelLabel?: string;
  acceptLabel?: string;
  destructive?: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatDialogModule],
  styles: `
    [mat-dialog-title], [mat-dialog-content] p, button {
      overflow-wrap: anywhere;
      white-space: normal;
    }
    [mat-dialog-content] p { color: var(--bodyColor); }
    [mat-dialog-actions] { flex-wrap: wrap; gap: var(--space-4); }
    button:focus-visible { outline: 2px solid var(--primaryColor) !important; outline-offset: 2px; }
  `,
  template: `
    <h1 mat-dialog-title>
      {{ data.title || 'هشدار' }}
    </h1>

    <div mat-dialog-content>
      <p>{{ data.message }}</p>
    </div>

    <div mat-dialog-actions align="end">
      <button type="button" mat-stroked-button [attr.cdkFocusInitial]="data.destructive ? '' : null" (click)="close(false)">
        {{ data.cancelLabel || 'لغو' }}
      </button>

      <button type="button" mat-flat-button [color]="data.destructive ? 'warn' : 'primary'"
        [attr.cdkFocusInitial]="data.destructive ? null : ''" (click)="close(true)">
        {{ data.acceptLabel || 'تأیید' }}
      </button>
    </div>
  `
})
export class ConfirmDialogComponent {
  constructor(
    private dialogRef: MatDialogRef<ConfirmDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ConfirmDialogData
  ) {}

  close(result: boolean): void {
    this.dialogRef.close(result);
  }
}
