import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GroupsService } from './groups.service';

describe('System group membership contract', () => {
  let service: GroupsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GroupsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the bounded member catalog and existing exact mutation routes', () => {
    service.memberCatalog('group', { pageNumber: 2, pageSize: 10,
      filters: [{ filterBy: '__global', value: 'sample', operatorType: 'contains' }] }).subscribe();
    const page = http.expectOne(req => req.url === '/api/system/Groups/group/members/catalog');
    expect(page.request.method).toBe('GET');
    expect(page.request.params.get('pageNumber')).toBe('2');
    expect(page.request.params.get('search')).toBe('sample');
    page.flush({ data: [], pageNumber: 2, totalCount: 0, totalPages: 0 });
    service.setMember('group', 'user', true).subscribe();
    const add = http.expectOne('/api/system/Groups/group/addmembers');
    expect(add.request.method).toBe('POST');
    expect(add.request.body).toEqual({ userIds: ['user'] }); add.flush(null);
    service.setMember('group', 'user', false).subscribe();
    const remove = http.expectOne('/api/system/Groups/group/members/user');
    expect(remove.request.method).toBe('DELETE');
    expect(remove.request.body).toBeNull(); remove.flush(null);
  });
  it('uses the group role catalog and single-pair writes', () => {
    service.roleCatalog('group', { pageNumber: 1, pageSize: 10, filters: [] }).subscribe();
    const read = http.expectOne(req => req.url === '/api/system/Groups/group/roles');
    expect(read.request.method).toBe('GET');
    expect(read.request.params.get('pageSize')).toBe('10');
    read.flush({ data: [], pageNumber: 1, totalCount: 0, totalPages: 0 });
    for (const assigned of [true, false]) {
      service.setRole('group', 'role', assigned).subscribe();
      const write = http.expectOne('/api/system/Groups/group/roles/role');
      expect(write.request.method).toBe(assigned ? 'PUT' : 'DELETE');
      write.flush(null);
    }
  });
});
