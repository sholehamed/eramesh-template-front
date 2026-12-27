import { FormGroup, FormControl } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminsService } from './admins.service';

describe('System admin API contract', () => {
  let service: AdminsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the dedicated System admin list and allowlisted create contract', () => {
    const query = { pageNumber: 1, pageSize: 10, filters: [] };
    service.pagedList(query).subscribe();
    const list = http.expectOne('/api/system/Admins/pagedList');
    expect(list.request.body).toEqual(query);
    list.flush({ pageNumber: 1, totalPages: 0, totalCount: 0, data: [] });
    const form = new FormGroup({
      userName: new FormControl('fixture'), firstName: new FormControl('First'), lastName: new FormControl('Last'),
      email: new FormControl('fixture@example.test'), isActive: new FormControl(true), password: new FormControl('ignored'),
    });
    service.create(form).subscribe();
    const create = http.expectOne('/api/system/Admins/');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ userName: 'fixture', firstName: 'First', lastName: 'Last', email: 'fixture@example.test' });
    create.flush({ id: 'fixture', isActive: false });
  });

  it('issues only via the distinct initial credential route', () => {
    service.issueInitialPassword('fixture').subscribe();
    const issue = http.expectOne('/api/system/Admins/fixture/temporary-password');
    expect(issue.request.method).toBe('POST');
    expect(issue.request.body).toEqual({});
    issue.flush({ temporaryPassword: 'fixture', expiresAtUtc: new Date().toISOString() });
  });
});
