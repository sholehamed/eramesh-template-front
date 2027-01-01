import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicWebsiteService, WebsiteState } from '../public-website.service';
import { TenantWebsiteComponent } from './tenant-website.component';

describe('TenantWebsiteComponent', () => {
  for (const state of ['unpublished', 'not_found', 'unavailable', 'platform'] as WebsiteState[]) {
    it('shows workspace login only for a known workspace: ' + state, () => {
      TestBed.configureTestingModule({
        imports: [TenantWebsiteComponent],
        providers: [provideRouter([]), { provide: PublicWebsiteService, useValue: { read: () => of(state) } }],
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
