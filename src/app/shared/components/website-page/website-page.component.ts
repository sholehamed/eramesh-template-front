import { Component, computed, input } from '@angular/core';
import { WebsiteHeroComponent } from '../website-hero/website-hero.component';
import { WebsiteContent, websiteSections } from './website-content';

@Component({
  selector: 'app-website-page',
  imports: [WebsiteHeroComponent],
  template: `
    <div class="site-page" dir="rtl">
      <app-website-hero [title]="content().title" [description]="content().description" />
      @for (section of sections(); track section) {
      @if (section === 'about' && content().about; as about) {
        <section class="site-section" aria-label="درباره ما">
          <h2>درباره ما</h2>
          <p>{{ about }}</p>
        </section>
      }
      @if (section === 'contact' && (content().contactPhone || content().contactAddress)) {
        <section class="site-section" aria-label="راه‌های ارتباطی">
          <h2>راه‌های ارتباطی</h2>
          <dl>
            @if (content().contactPhone; as phone) {
              <div><dt>تلفن</dt><dd dir="auto">{{ phone }}</dd></div>
            }
            @if (content().contactAddress; as address) {
              <div><dt>نشانی</dt><dd>{{ address }}</dd></div>
            }
          </dl>
        </section>
      }
      }
    </div>
  `,
  styles: `
    .site-page { display: grid; gap: clamp(1rem, 3vw, 2rem); }
    .site-section { padding: clamp(1.25rem, 4vw, 3rem); color: var(--headingColor);
      background: var(--cardBgColor); border: 1px solid var(--borderColor); border-radius: 1rem; overflow-wrap: anywhere; }
    h2 { margin: 0 0 1rem; font-size: clamp(1.15rem, 3vw, 1.65rem); color: var(--headingColor); }
    p, dd { color: var(--bodyColor); line-height: 1.95; white-space: pre-wrap; margin: 0; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 1rem; margin: 0; }
    dt { color: var(--headingColor); font-weight: 600; margin-bottom: .4rem; }
  `,
})
export class WebsitePageComponent {
  readonly content = input.required<WebsiteContent>();
  readonly sections = computed(() => websiteSections(this.content()));
}
