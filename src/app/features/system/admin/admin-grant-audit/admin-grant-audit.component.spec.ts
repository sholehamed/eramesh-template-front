import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AdminsService, GrantAuditPage } from '../admins.service';
import { AdminGrantAuditComponent } from './admin-grant-audit.component';

describe('System grant audit viewer', () => {
  it('preserves direct deny versus inheritance and clears stale data on a failed refresh', async () => {
    const response = new Subject<GrantAuditPage>();
    let loads = 0;
    await TestBed.configureTestingModule({
      imports: [AdminGrantAuditComponent],
      providers: [provideRouter([]), { provide: AdminsService,
        useValue: { grantAudit: () => { loads++; return response; } } }],
    }).compileComponents();
    const component = TestBed.createComponent(AdminGrantAuditComponent).componentInstance;
    const query = { pageNumber: 1, pageSize: 10, filters: [] };
    component.load(query);
    expect(component.loading()).toBe(true);
    response.next({ pageNumber: 1, totalCount: 1, totalPages: 1, data: [{
      id: 'event', actorUserId: 'actor', targetId: 'target', relatedId: 'permission',
      kind: 'UserPermission', action: 'clear', previousGrant: false, currentGrant: null,
      occurredAtUtc: '2026-01-01T10:00:00Z',
    }] });
    expect(component.list()?.data[0].id).toBe('event');
    expect(component.grantLabel(false, 'UserPermission')).toBe('رد');
    expect(component.grantLabel(null, 'UserPermission')).toBe('ارث‌بری');
    component.reload();
    expect(component.list()).toBeNull();
    response.error({ status: 403 });
    expect(component.loading()).toBe(false);
    expect(component.error()).toContain('مجاز نیست');
    expect(loads).toBe(2);
  });
  it('selects separate lifecycle and denial APIs and preserves unknown actor/state', async () => {
    const calls: string[] = [];
    const empty = { pageNumber: 1, totalCount: 0, totalPages: 0, data: [] };
    await TestBed.configureTestingModule({
      imports: [AdminGrantAuditComponent],
      providers: [provideRouter([]), { provide: AdminsService, useValue: {
        grantAudit: () => { calls.push('grant'); return of(empty); },
        lifecycleAudit: () => { calls.push('lifecycle'); return of(empty); },
        denialAudit: () => { calls.push('denial'); return of(empty); },
      } }],
    }).compileComponents();
    const component = TestBed.createComponent(AdminGrantAuditComponent).componentInstance;
    component.kind = 'lifecycle';
    component.load({ pageNumber: 1, pageSize: 10, filters: [] });
    expect(component.columns.some(x => x.key === 'targetUserId')).toBe(true);
    expect(component.stateLabel(null)).toBe('—');
    component.kind = 'denial';
    component.ngOnChanges();
    expect(component.columns.some(x => x.key === 'routeTemplate')).toBe(true);
    expect(component.outcomeLabel('challenge')).toContain('401');
    expect(calls).toEqual(['lifecycle', 'denial']);
  });
});
