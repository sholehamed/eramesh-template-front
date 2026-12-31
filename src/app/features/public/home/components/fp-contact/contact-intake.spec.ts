import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FpContactComponent } from './fp-contact.component';

describe('Public contact intake', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const page = TestBed.runInInjectionContext(() => new FpContactComponent());
    const http = TestBed.inject(HttpTestingController);
    const request = () => http.expectOne(r => r.method === 'POST' && r.url.endsWith('/public/contact'));
    page.contact.patchValue({ contactName: 'نمونه', contactEmail: 'user@example.org', contactMessage: 'پیام' });
    return { page, http, request };
  }

  it('prevents duplicate writes and confirms only a 204', () => {
    const { page, http, request } = setup();
    page.submit();
    page.submit();
    request().flush(null, { status: 204, statusText: 'No Content' });
    expect(page.sent()).toBe(true);
    expect(page.contact.controls.contactMessage.value).toBe('');
    http.verify();
  });

  it('keeps the draft on failure and permits a manual retry', () => {
    const { page, http, request } = setup();
    for (const status of [429, 503, 200]) {
      page.submit();
      request().flush(null, { status, statusText: 'Response' });
      expect(page.sent()).toBe(false);
      expect(page.sending()).toBe(false);
      expect(page.contact.controls.contactMessage.value).toBe('پیام');
    }
    http.verify();
  });
});
