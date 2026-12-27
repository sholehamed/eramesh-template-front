import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { validMenuVersion } from './menu-management.model';
import { MenuApiService } from './menu-management.service';

describe('Menu administration API contract', () => {
  it('requires an opaque eight-byte version for UI mutations', () => {
    expect(validMenuVersion('AAAAAAAAAAE=')).toBe(true);
    expect(validMenuVersion('AAAAAAAAAAJ=')).toBe(false);
    expect(validMenuVersion(undefined)).toBe(false);
    expect(validMenuVersion('bad')).toBe(false);
  });
  it('deletes a category through the registered endpoint with expected version', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(MenuApiService).deleteCategory('id', 'AAAAAAAAAAE=').subscribe();
    const req = http.expectOne(r => r.url === environment.apiUrl + '/system/MenuCategories/id');
    expect(req.request.method).toBe('DELETE');
    expect(req.request.params.get('expectedVersion')).toBe('AAAAAAAAAAE=');
    req.flush(null);
    http.verify();
  });
  it('updates category with body ID at the registered PUT endpoint', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(MenuApiService).updateCategory('id', { title: 'Updated', order: 2, isActive: true, expectedVersion: 'AAAAAAAAAAE=' }).subscribe();
    const req = http.expectOne(environment.apiUrl + '/system/MenuCategories');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ id: 'id', title: 'Updated', order: 2, isActive: true, expectedVersion: 'AAAAAAAAAAE=' });
    req.flush(null);
    http.verify();
  });
});
