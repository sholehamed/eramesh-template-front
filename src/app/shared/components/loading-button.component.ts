import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-loading-button',
  standalone: true,
  imports: [MatButtonModule, NgTemplateOutlet],
  styles: `
    :host { display: contents; }
    .progress-icon {
      display: inline-block;
      vertical-align: middle;
      width: 1em;
      height: 1em;
      border: 2px solid currentColor;
      border-inline-end-color: transparent;
      border-radius: 50%;
      flex: none;
    }
    @media (prefers-reduced-motion: no-preference) {
      .progress-icon { animation: turn .8s linear infinite; }
    }
    @keyframes turn { to { transform: rotate(1turn); } }
  `,
  template: `
    @if (variant() === 'text') {
      <button mat-button [type]="type()" [disabled]="loading() || disabled()"
              [attr.aria-busy]="loading()" (click)="activate()">
        <ng-container [ngTemplateOutlet]="content" />
      </button>
    } @else if (variant() === 'outlined') {
      <button mat-stroked-button [type]="type()" [disabled]="loading() || disabled()"
              [attr.aria-busy]="loading()" (click)="activate()">
        <ng-container [ngTemplateOutlet]="content" />
      </button>
    } @else {
      <button mat-flat-button color="primary" [type]="type()" [disabled]="loading() || disabled()"
              [attr.aria-busy]="loading()" (click)="activate()">
        <ng-container [ngTemplateOutlet]="content" />
      </button>
    }
    <ng-template #content>
      @if (loading()) {
        <span class="progress-icon" aria-hidden="true"></span>
        <span role="status">{{ loadingLabel() }}</span>
      } @else {
        @if (icon()) { <i class="material-symbols-outlined" aria-hidden="true">{{ icon() }}</i> }
        {{ label() }}
      }
    </ng-template>
  `,
})
export class LoadingButtonComponent {
  readonly variant = input<'filled' | 'outlined' | 'text'>('filled');
  readonly action = output<void>();

  protected activate(): void {
    if (this.type() === 'button' && !this.loading() && !this.disabled()) this.action.emit();
  }

  readonly type = input<'button' | 'submit'>('button');
  readonly loading = input.required<boolean>();
  readonly disabled = input(false);
  readonly label = input.required<string>();
  readonly loadingLabel = input('در حال انجام…');
  readonly icon = input('');
}
