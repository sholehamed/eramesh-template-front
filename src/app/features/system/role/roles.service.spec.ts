import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RolesService } from './roles.service';

describe('RolesService same-origin transport', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('uses the existing BaseService path under /api', () => {
    const service = TestBed.inject(RolesService);
    service.getById('sample-role').subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/system/Roles/sample-role');
    expect(request.request.method).toBe('GET');
    request.flush({ id: 'sample-role' });
  });
});
