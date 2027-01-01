import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicWebsiteService, WebsiteState } from '../public-website.service';
import { TenantWebsiteComponent } from './tenant-website.component';

describe('TenantWebsiteComponent', () => {
  it('renders the public hero as text, not executable markup', () => {
    TestBed.configureTestingModule({
      imports: [TenantWebsiteComponent],
      providers: [provideRouter([]), { provide: PublicWebsiteService, useValue: {
        read: () => of({ state: 'published', content: { title: '<script>example</script>', description: 'Public text' } }),
      } }],
    });
    const fixture = TestBed.createComponent(TenantWebsiteComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('app-website-hero h1')?.textContent).toBe('<script>example</script>');
    expect(page.querySelector('script')).toBeNull();
    expect(page.querySelector('app-website-hero p')?.textContent).toBe('Public text');
  });
  for (const state of ['unpublished', 'not_found', 'unavailable', 'platform'] as WebsiteState[]) {
    it('shows workspace login only for a known workspace: ' + state, () => {
      TestBed.configureTestingModule({
        imports: [TenantWebsiteComponent],
        providers: [provideRouter([]), { provide: PublicWebsiteService, useValue: { read: () => of({ state }) } }],
      });
      const fixture = TestBed.createComponent(TenantWebsiteComponent);
      fixture.detectChanges();
      const page = fixture.nativeElement as HTMLElement;
      expect(!!page.querySelector('a[href="/auth/login"]')).toBe(state === 'unpublished');
      expect(page.querySelector('h1')?.textContent?.trim()).toBeTruthy();
      expect(page.querySelector('a[href^="/start"]')).toBeNull();
    });
  }
});
