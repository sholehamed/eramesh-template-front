import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { NavbarComponent } from './navbar.component';

describe('Header navigation', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [NavbarComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(NavbarComponent);
    fixture.componentRef.setInput('sections', [
      { title: 'مدیریت', items: [{ title: 'دسترسی', childs: [
        { title: 'نقش‌ها', route: '/system/roles' }, { title: 'بدون مسیر' }
      ] }] },
      { title: 'خالی', items: [] }
    ]);
    fixture.detectChanges();
    return fixture;
  }

  it('replaces system links when the provided workspace navigation changes', () => {
    const fixture = setup();
    const groups = fixture.componentInstance.groups;
    expect(groups()).toHaveLength(1);
    expect(groups()[0].items[0].children.map(child => child.route)).toEqual(['/system/roles']);
    fixture.componentRef.setInput('sections', [
      { title: 'فضای کاری', items: [{ title: 'داشبورد', route: '/dashboard', childs: [] }] }
    ]);
    fixture.detectChanges();
    expect(groups()[0].items[0].route).toBe('/dashboard');
    expect(fixture.nativeElement.textContent).not.toContain('مدیریت');
    expect(fixture.nativeElement.textContent).toContain('فضای کاری');
  });

  it('hides stale triggers on failure and delegates retry to the sidebar', () => {
    const fixture = setup();
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('مدیریت');
    fixture.nativeElement.querySelector('button').click();
    expect(retries).toBe(1);
  });
});
