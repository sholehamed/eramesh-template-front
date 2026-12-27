import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiResourcesService } from './api-resources.service';

describe('ApiResourcesService', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('uses the distinct scoped and global list contracts and scoped sync', () => {
    const service = TestBed.inject(ApiResourcesService);
    const http = TestBed.inject(HttpTestingController);
    const query = { filters: [], pageNumber: 1, pageSize: 10 };
    service.pagedList(query).subscribe();
    const global = http.expectOne('/api/System/ApiResources/pagedList');
    expect(global.request.method).toBe('POST');
    global.flush({ data: [] });
    service.ChildpagedList('resource-id', query).subscribe();
    http.expectOne('/api/System/ApiResources/resource-id/pagedList').flush({ data: [] });
    service.sync('resource-id').subscribe();
    const sync = http.expectOne('/api/System/ApiResources/resource-id/sync');
    expect(sync.request.method).toBe('PATCH');
    expect(sync.request.body).toEqual({});
    sync.flush(null);
  });
});
