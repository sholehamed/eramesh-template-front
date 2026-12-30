import { Component, input } from '@angular/core';

/** Decorative only. The containing region announces loading once. */
@Component({
  selector: 'app-skeleton',
  standalone: true,
  host: { 'aria-hidden': 'true', '[attr.data-kind]': 'kind()' },
  template: `
    @switch (kind()) {
      @case ('metric') {
        <span class="circle"></span>
        <div class="lines"><span></span><span></span></div>
      }
      @case ('form') {
        <div class="fields">
          @for (slot of [1, 2, 3, 4]; track slot) {
            <div class="lines"><span class="title"></span><span class="field"></span></div>
          }
        </div>
      }
      @case ('chart') {
        <span class="title"></span>
        <span class="plot"></span>
      }
      @case ('rows') {
        <div class="lines"><span></span><span></span><span></span></div>
      }
      @default { <span></span> }
    }
  `,
  styles: `
    :host, .lines { display: grid; gap: 12px; min-width: 0; width: 100%; }
    span {
      display: block;
      height: 14px;
      border-radius: 6px;
      background: var(--borderColor);
    }
    .lines span:nth-child(2) { width: 80%; }
    .lines span:nth-child(3) { width: 60%; }
    :host([data-kind="metric"]) {
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
    }
    .circle { width: 36px; height: 36px; border-radius: 50%; }
    .title { width: 45%; }
    .fields {
      display: grid;
      gap: 20px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .fields .lines .field { width: 100%; height: 48px; }
    @media (max-width: 575px) {
      .fields { grid-template-columns: minmax(0, 1fr); }
    }
    .plot { height: 128px; }
    @media (prefers-reduced-motion: no-preference) {
      span { animation: skeleton-pulse 1.2s ease-in-out infinite alternate; }
    }
    @keyframes skeleton-pulse { from { opacity: .45; } to { opacity: 1; } }
  `,
})
export class SkeletonComponent {
  readonly kind = input<'line' | 'rows' | 'metric' | 'chart' | 'form'>('line');
}
