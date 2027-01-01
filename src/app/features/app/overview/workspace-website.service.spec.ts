import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';

describe('WorkspaceWebsiteService', () => {
  const tenantId = '11111111-2222-3333-4444-555555555555';
  const url = '/api/tenant/workspace/business/website';
  const editor: WebsiteEditor = { tenantId, version: 'AQAAAAAAAAA=', draft: null, published: null };
  let service: WorkspaceWebsiteService, http: HttpTestingController, allowed: boolean, afterRefresh: boolean, csrf: number;
  beforeEach(() => {
    allowed = afterRefresh = true;
    csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: {
        session: () => ({ user: { id: 'actor' }, context: { tenantId } }),
        allows: (key: string) => allowed && key === 'TENANT.WEBSITE.MANAGE',
        load: () => { allowed = afterRefresh; return of(undefined); },
      } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(WorkspaceWebsiteService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('saves a draft separately from publication with CSRF and version', () => {
    const draft = { title: 'Public', description: 'Text', about: 'About', contactPhone: '02112345678', contactAddress: null };
    service.change(editor, 'save', draft).subscribe();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ action: 'save', expectedVersion: editor.version, content: draft });
    expect(csrf).toBe(1);
    const saved = { ...editor, draft, version: 'AgAAAAAAAAA=' };
    request.flush(saved);
    service.change(saved, 'publish', null).subscribe();
    const publish = http.expectOne(url);
    expect(publish.request.body).toEqual({ action: 'publish', expectedVersion: saved.version, content: null });
    publish.flush({ ...saved, published: draft, version: 'AwAAAAAAAAA=' });
  });
  it('uploads raw brand files with a slot precondition and CSRF, then deletes by the returned version', () => {
    const file = new File(['image'], 'logo.png', { type: 'image/png' });
    service.changeBrand('logo', null, file).subscribe();
    const upload = http.expectOne(url + '/brand/logo');
    expect(upload.request.method).toBe('PUT');
    expect(upload.request.body).toBe(file);
    expect(upload.request.headers.get('If-Match')).toBe('"none"');
    expect(csrf).toBe(1);
    upload.flush({ logoVersion: tenantId, faviconVersion: null });
    service.changeBrand('logo', tenantId, null).subscribe();
    const remove = http.expectOne(url + '/brand/logo');
    expect(remove.request.method).toBe('DELETE');
    expect(remove.request.headers.get('If-Match')).toBe('"' + tenantId + '"');
    remove.flush({ logoVersion: null, faviconVersion: null });
  });
  it('rejects a foreign response and a revoked grant before issuing a write', () => {
    let code = 0;
    service.read().subscribe({ error: err => code = err.status });
    http.expectOne(url).flush({ ...editor, tenantId: 'foreign' });
    expect(code).toBe(422);
    afterRefresh = false;
    service.change(editor, 'unpublish', null).subscribe({ error: err => code = err.status });
    expect(code).toBe(403);
    expect(csrf).toBe(0);
    http.expectNone(() => true);
  });
});
