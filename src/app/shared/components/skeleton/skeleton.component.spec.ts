import { TestBed } from '@angular/core/testing';
import { SkeletonComponent } from './skeleton.component';

describe('SkeletonComponent', () => {
  it('switches layouts without announcing decorative placeholders', () => {
    const fixture = TestBed.createComponent(SkeletonComponent);
    const host: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.getAttribute('data-kind')).toBe('line');
    for (const [kind, selector, count] of [
      ['metric', '.circle', 1],
      ['chart', '.plot', 1],
      ['form', '.field', 4],
      ['rows', '.lines span', 3],
    ] as const) {
      fixture.componentRef.setInput('kind', kind);
      fixture.detectChanges();
      expect(host.querySelectorAll(selector).length).toBe(count);
    }
    expect(host.querySelector('.plot')).toBeNull();
  });
});
