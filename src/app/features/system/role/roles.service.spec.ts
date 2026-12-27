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
  it('includes uncategorized permissions and sends the expected baseline', () => {
    const service = TestBed.inject(RolesService);
    const http = TestBed.inject(HttpTestingController);
    service.getRolePermissionTreeNodes('sample-role').subscribe(result => {
      expect(result.nodes[0].children?.[0].id).toBe('p');
      expect(result.selectedPermissionIds).toEqual(['p']);
    });
    http.expectOne('/api/system/Roles/sample-role/permissions/tree').flush({
      modules: [], selectedPermissionIds: ['p'],
      uncategorizedPermissions: [{ id: 'p', code: 'P.READ', name: 'Read', isActive: true }],
    });
    service.updateRolePermissions('sample-role', [], ['p']).subscribe();
    const request = http.expectOne('/api/system/Roles/sample-role/permissions');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ permissionIds: [], expectedCurrentPermissionIds: ['p'] });
    request.flush(null);
  });
});
