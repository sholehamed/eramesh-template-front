import { Component, input } from '@angular/core';

@Component({
  selector: 'app-website-hero',
  template: `
    <section class="hero" dir="rtl">
      <h1>{{ title() }}</h1>
      @if (description()) { <p>{{ description() }}</p> }
    </section>
  `,
  styles: `
    .hero {
      background: var(--surfaceColor);
      border: 1px solid var(--borderColor);
      border-radius: 1rem;
      padding: clamp(2rem, 8vw, 6rem) clamp(1rem, 4vw, 4rem);
      text-align: center;
      overflow-wrap: anywhere;
      color: var(--headingColor);
    }
    h1 { font-size: clamp(1.75rem, 5vw, 3rem); color: var(--headingColor); line-height: 1.5; margin: 0; }
    p { max-width: 48rem; margin: 1rem auto 0; color: var(--bodyColor); line-height: 1.9; white-space: pre-wrap; }
  `,
})
export class WebsiteHeroComponent {
  readonly title = input.required<string>();
  readonly description = input('');
}
