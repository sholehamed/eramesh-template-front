import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { MenuApiService } from './menu-management.service';

describe('Menu administration API contract', () => {
  it('updates category with body ID at the registered PUT endpoint', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(MenuApiService).updateCategory('id', { title: 'Updated', order: 2, isActive: true }).subscribe();
    const req = http.expectOne(environment.apiUrl + '/system/MenuCategories');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ id: 'id', title: 'Updated', order: 2, isActive: true });
    req.flush(null);
    http.verify();
  });
});
