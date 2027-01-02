import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { isPlatformWebsiteHost } from './platform-host.guard';
import { PublicWebsiteService, validWebsiteContent } from './public-website.service';

describe('public website host boundary', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('only treats exact product and www hosts as the platform', () => {
    expect(isPlatformWebsiteHost('SHINERA.IR.', 'shinera.ir')).toBe(true);
    expect(isPlatformWebsiteHost('www.shinera.ir', 'shinera.ir')).toBe(true);
    expect(isPlatformWebsiteHost('demo.shinera.ir', 'shinera.ir')).toBe(false);
    expect(isPlatformWebsiteHost('shinera.ir.evil.test', 'shinera.ir')).toBe(false);
    expect(isPlatformWebsiteHost('localhost', '')).toBe(false);
  });

  it('uses the current origin without sending a tenant selector', async () => {
    const result = firstValueFrom(TestBed.inject(PublicWebsiteService).read());
    const req = TestBed.inject(HttpTestingController).expectOne('/api/public/website');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    expect(req.request.headers.has('X-Tenant-Id')).toBe(false);
    req.flush({ state: 'unpublished' });
    expect(await result).toEqual({ state: 'unpublished' });
  });

  it('renders only the published content from a valid response', async () => {
    const result = firstValueFrom(TestBed.inject(PublicWebsiteService).read());
    const content = { title: 'Public', description: 'Public text', about: 'Public about', contactPhone: null, contactAddress: 'Public address' };
    TestBed.inject(HttpTestingController).expectOne('/api/public/website').flush({ state: 'published', content, draft: 'private' });
    expect(await result).toEqual({ state: 'published', content });
  });

  it('accepts only a bounded unique composition and preserves legacy defaults', () => {
    const content = { title: 'Public', description: '' };
    for (const sections of [undefined, null, [], ['contact', 'about']])
      expect(validWebsiteContent({ ...content, sections })).toBe(true);
    for (const sections of ['contact', ['hero'], ['booking'], ['about', 'about'], ['about', null]])
      expect(validWebsiteContent({ ...content, sections })).toBe(false);
  });

  it('distinguishes confirmed unknown sites from older APIs and network failures', async () => {
    const service = TestBed.inject(PublicWebsiteService);
    const http = TestBed.inject(HttpTestingController);
    for (const [status, response, expected] of [
      [404, { state: 'not_found' }, 'not_found'],
      [404, '', 'unavailable'],
      [503, '', 'unavailable'],
      [200, { state: 'published' }, 'unavailable'],
    ] as const) {
      const result = firstValueFrom(service.read());
      http.expectOne('/api/public/website').flush(response, { status, statusText: 'Response' });
      expect(await result).toEqual({ state: expected });
    }
  });
});
