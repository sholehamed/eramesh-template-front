import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ContactAvailabilityService } from './contact-availability.service';

describe('Public contact availability', () => {
  for (const result of [true, false, 'true', null, 'offline']) {
    it('requires an explicit true response for ' + JSON.stringify(result), () => {
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      const service = TestBed.inject(ContactAvailabilityService);
      const http = TestBed.inject(HttpTestingController);
      expect(service.available()).toBeNull();
      const request = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/public/contact/available'));
      if (result === 'offline') request.flush(null, { status: 503, statusText: 'Unavailable' });
      else request.flush(result);
      expect(service.available()).toBe(result === true);
      http.verify();
    });
  }
});
