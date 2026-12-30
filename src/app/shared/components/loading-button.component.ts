import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-loading-button',
  standalone: true,
  imports: [MatButtonModule],
  styles: `
    :host { display: contents; }
    .progress-icon {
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
    <button mat-flat-button color="primary" [type]="type()"
            [disabled]="loading() || disabled()" [attr.aria-busy]="loading()">
      @if (loading()) {
        <span class="progress-icon" aria-hidden="true"></span>
        <span role="status">{{ loadingLabel() }}</span>
      } @else {
        @if (icon()) { <i class="material-symbols-outlined" aria-hidden="true">{{ icon() }}</i> }
        {{ label() }}
      }
    </button>
  `,
})
export class LoadingButtonComponent {
  readonly type = input<'button' | 'submit'>('button');
  readonly loading = input.required<boolean>();
  readonly disabled = input(false);
  readonly label = input.required<string>();
  readonly loadingLabel = input('در حال انجام…');
  readonly icon = input('');
}
