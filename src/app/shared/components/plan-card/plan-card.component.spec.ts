import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlanCardComponent, PlanCardModel } from './plan-card.component';

describe('PlanCardComponent', () => {
  const plan: PlanCardModel = {
    key: 'base', title: 'Base plan', subtitle: 'A practical plan',
    monthlyPrice: 10000, yearlyPrice: 100000, badge: 'Popular',
    recommended: false, features: ['First feature', 'Second feature'],
  };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the same pricing content in preview but never enables checkout by default', () => {
    const fixture = TestBed.createComponent(PlanCardComponent);
    fixture.componentRef.setInput('plan', plan);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h3')?.textContent).toBe('Base plan');
    expect(host.querySelector('.pro-badge')?.textContent).toBe('Popular');
    expect(host.querySelector('.saving')?.textContent).toContain(new Intl.NumberFormat('fa-IR').format(20000));
    expect(host.querySelectorAll('li').length).toBe(2);
    expect(host.querySelectorAll('a').length).toBe(0);
    expect(host.querySelectorAll('button[type="button"]:disabled').length).toBe(2);
    const content = host.querySelector('article')?.textContent;
    fixture.componentRef.setInput('checkoutEnabled', true);
    fixture.detectChanges();
    expect(host.querySelector('article')?.textContent).toBe(content);
    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>('a'));
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toContain('plan=base');
    expect(links[0].getAttribute('href')).toContain('billingCycle=monthly');
    expect(links[1].getAttribute('href')).toContain('billingCycle=yearly');
    expect(host.querySelectorAll('button').length).toBe(0);
  });

  it('does not render a checkout choice or saving for invalid or missing offers', () => {
    const fixture = TestBed.createComponent(PlanCardComponent);
    fixture.componentRef.setInput('plan', { ...plan, monthlyPrice: 0, yearlyPrice: null, badge: null, recommended: true });
    fixture.componentRef.setInput('checkoutEnabled', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.pro-badge')?.textContent).toBe('پیشنهادی');
    expect(host.querySelectorAll('a, .price, .saving').length).toBe(0);
    expect(host.textContent).toContain('دوره‌ای برای ثبت‌نام موجود نیست');
    fixture.componentRef.setInput('plan', { ...plan, monthlyPrice: null });
    fixture.detectChanges();
    expect(host.querySelectorAll('a').length).toBe(1);
    expect(host.querySelector('.saving')).toBeNull();
  });
});
