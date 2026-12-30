import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BreadcrumbComponent } from './breadcrumb.component';

describe('Breadcrumb navigation', () => {
  it('updates links and keeps a single current item across query and route changes', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{
        path: 'resources', data: { breadcrumb: 'منابع' },
        children: [
          { path: 'edit', component: BreadcrumbComponent, data: { breadcrumb: ' ویرایش ' } },
          { path: 'new', component: BreadcrumbComponent, data: { breadcrumb: 'جدید' } },
        ],
      }])],
    });
    const fixture = TestBed.createComponent(BreadcrumbComponent);
    const host: HTMLElement = fixture.nativeElement;
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/resources/edit?tab=1');
    fixture.detectChanges();
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/resources');
    expect(host.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('ویرایش');
    await router.navigateByUrl('/resources/new');
    fixture.detectChanges();
    expect(host.querySelectorAll('[aria-current="page"]').length).toBe(1);
    expect(host.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('جدید');
  });
});
