import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AdminsService, GrantRow, PermissionGrantRow } from '../admins.service';
import { AdminGrantsComponent } from './admin-grants.component';

describe('direct System grant editor', () => {
  let fixture: ComponentFixture<AdminGrantsComponent>;
  let rows: GrantRow[];
  let calls: (boolean | null)[];
  let response: Subject<void>;
  let confirmed: boolean;
  let loads: number;
  const row: PermissionGrantRow = { id: 'perm', name: 'Permission', code: 'FIXTURE', isActive: true, isGranted: null, canAssign: true };
  const query = { pageNumber: 1, pageSize: 10, filters: [] };
  beforeEach(async () => {
    rows = [row]; calls = []; response = new Subject<void>(); confirmed = true; loads = 0;
    await TestBed.configureTestingModule({
      imports: [AdminGrantsComponent],
      providers: [provideRouter([]), { provide: AdminsService, useValue: {
        grantPage: () => { loads++; return of({ data: rows, pageNumber: 1, totalCount: rows.length, totalPages: 1 }); },
        setPermission: (_id: string, _related: string, desired: boolean | null) => { calls.push(desired); return response; },
      } }],
    }).overrideComponent(AdminGrantsComponent, {
      add: { providers: [{ provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(confirmed) }) } }] },
    }).compileComponents();
    fixture = TestBed.createComponent(AdminGrantsComponent);
    fixture.componentInstance.userId = 'fixture';
    fixture.componentInstance.kind = 'permissions';
    fixture.componentInstance.load(query);
  });
  it('requires confirmation, distinguishes deny from inheritance and reloads server state', () => {
    const component = fixture.componentInstance;
    expect(component.canChange(row, null)).toBe(false);
    confirmed = false;
    component.change(row, false);
    expect(calls.length).toBe(0);
    confirmed = true;
    component.change(row, false);
    component.change(row, true);
    expect(calls).toEqual([false]);
    rows = [{ ...row, isGranted: false }];
    response.next(); response.complete();
    expect(loads).toBe(2);
    expect(component.list()?.data[0].isGranted).toBe(false);
    expect(component.canChange(rows[0], null)).toBe(true);
    response = new Subject<void>();
    component.change(rows[0], null);
    expect(calls).toEqual([false, null]);
  });

  it('rejects new grants on ineligible targets and never retries a failed write', () => {
    const component = fixture.componentInstance;
    rows = [{ ...row, canAssign: false, isGranted: true }];
    component.reload();
    component.change(rows[0], false);
    expect(calls.length).toBe(0);
    component.change(rows[0], null);
    response.error({ status: 409 });
    expect(component.needsReload()).toBe(true);
    expect(component.list()).toBeNull();
    component.change(rows[0], null);
    expect(calls).toEqual([null]);
  });
});
