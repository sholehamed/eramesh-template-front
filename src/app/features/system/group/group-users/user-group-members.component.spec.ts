import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { GroupsService, GroupMemberRow, GroupRoleRow } from '../groups.service';
import { UserGroupMembersComponent } from './user-group-members.component';

describe('System group membership editor', () => {
  let fixture: ComponentFixture<UserGroupMembersComponent>;
  let rows: GroupMemberRow[];
  let calls: boolean[];
  let roleRows: GroupRoleRow[];
  let roleCalls: boolean[];
  let response: Subject<void>;
  let confirmed: boolean;
  let loads: number;
  const row: GroupMemberRow = { id: 'user', userName: 'fixture', firstName: null, lastName: null,
    isActive: true, isMember: false, canAssign: true, canRemove: true };
  const query = { pageNumber: 1, pageSize: 10, filters: [] };
  beforeEach(async () => {
    rows = [row]; calls = []; roleRows = []; roleCalls = []; response = new Subject<void>(); confirmed = true; loads = 0;
    await TestBed.configureTestingModule({
      imports: [UserGroupMembersComponent],
      providers: [provideRouter([]), { provide: GroupsService, useValue: {
        memberCatalog: () => { loads++; return of({ data: rows, pageNumber: 1, totalCount: rows.length, totalPages: 1 }); },
        roleCatalog: () => { loads++; return of({ data: roleRows, pageNumber: 1, totalCount: roleRows.length, totalPages: 1 }); },
        setRole: (_group: string, _role: string, desired: boolean) => { roleCalls.push(desired); return response; },
        setMember: (_group: string, _user: string, desired: boolean) => { calls.push(desired); return response; },
      } }],
    }).overrideComponent(UserGroupMembersComponent, {
      add: { providers: [{ provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(confirmed) }) } }] },
    }).compileComponents();
    fixture = TestBed.createComponent(UserGroupMembersComponent);
    fixture.componentInstance.groupId = 'group';
    fixture.componentInstance.load(query);
  });

  it('confirms, prevents duplicate writes and refreshes the actual membership', () => {
    const component = fixture.componentInstance;
    expect(component.canChange(row, false)).toBe(false);
    confirmed = false; component.change(row, true); expect(calls).toEqual([]);
    confirmed = true; component.change(row, true); component.change(row, true);
    expect(calls).toEqual([true]);
    rows = [{ ...row, isMember: true }];
    response.next(); response.complete();
    expect(loads).toBe(2);
    expect(component.list()?.data[0].isMember).toBe(true);
    response = new Subject<void>();
    component.change(rows[0], false);
    expect(calls).toEqual([true, false]);
  });

  it('blocks reserved/ineligible changes and requires read after uncertain write', () => {
    const component = fixture.componentInstance;
    rows = [{ ...row, canAssign: false, canRemove: false }]; component.reload();
    component.change(rows[0], true); expect(calls).toEqual([]);
    rows = [{ ...row, isMember: true, canAssign: false }]; component.reload();
    component.change(rows[0], false); response.error({ status: 409 });
    expect(component.needsReload()).toBe(true);
    expect(component.list()).toBeNull();
    component.change(rows[0], false); expect(calls).toEqual([false]);
  });
  it('reuses the editor for roles without invoking member mutations', () => {
    const component = fixture.componentInstance;
    const role: GroupRoleRow = { id: 'role', name: 'Operator', isActive: true, isAssigned: false, canAssign: true, canRemove: true };
    roleRows = [role]; component.kind = 'roles'; component.ngOnChanges();
    expect(component.canChange(row, true)).toBe(false);
    component.change(role, true);
    expect(roleCalls).toEqual([true]);
    expect(calls).toEqual([]);
    roleRows = [{ ...role, isAssigned: true }];
    response.next(); response.complete();
    expect(component.list()?.data[0].isAssigned).toBe(true);
    response = new Subject<void>();
    component.change(roleRows[0], false);
    expect(roleCalls).toEqual([true, false]);
  });
});
