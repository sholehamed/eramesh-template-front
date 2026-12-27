import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { SystemUiAccessService } from '../../../../shared/services/system-ui-access.service';
import { TokenStorageService } from '../../../../shared/services/token-storage.service';
import { AdminRow, AdminsService, InitialPassword } from '../admins.service';
import { AdminListComponent } from './admin-list.component';

describe('System credential issuance UI', () => {
  let fixture: ComponentFixture<AdminListComponent>;
  let response: Subject<InitialPassword>;
  let calls: string[];
  let confirmed: boolean;
  let allowed: boolean;
  const row: AdminRow = { id: 'target', userName: 'target', firstName: 'First', lastName: 'Last', email: 'fixture@example.test', isActive: false, isLockedOut: false };
  beforeEach(async () => {
    response = new Subject<InitialPassword>();
    calls = [];
    confirmed = true;
    allowed = true;
    const dialog = { open: () => ({ afterClosed: () => of(confirmed) }) };
    await TestBed.configureTestingModule({
      imports: [AdminListComponent],
      providers: [
        provideRouter([]),
        { provide: SystemUiAccessService, useValue: { snapshot: () => of({ schemaVersion: 2, entries: [{ key: 'system.admins.action.issue-temp-password', type: 'ACTION', route: null, allowed }] }) } },
        { provide: TokenStorageService, useValue: { getUserSub: () => 'self' } },
        { provide: AdminsService, useValue: { issueInitialPassword: (id: string) => { calls.push(id); return response; } } },
      ],
    }).overrideComponent(AdminListComponent, {
      // MatDialogModule provides its own service in the standalone injector.
      // Override at the component boundary so the real dialog is never invoked
      // by this isolated confirmation/state unit test.
      add: { providers: [{ provide: MatDialog, useValue: dialog }] },
    }).compileComponents();
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.componentInstance.ngOnInit();
    expect(fixture.debugElement.injector.get(MatDialog).open).toBe(dialog.open);
  });

  it('requires confirmation, prevents active/self and duplicate submissions, and clears the one-time reveal', () => {
    const component = fixture.componentInstance;
    component.issue({ ...row, isActive: true });
    component.issue({ ...row, id: 'self' });
    confirmed = false;
    component.issue(row);
    expect(calls.length).toBe(0);
    confirmed = true;
    component.issue(row);
    component.issue(row);
    expect(calls).toEqual(['target']);
    response.next({ temporaryPassword: 'ABCDEF-GHJKLM-NPQRST-UVWXYZ', expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });
    response.complete();
    expect(component.reveal()?.userName).toBe('target');
    component.issue(row);
    expect(calls.length).toBe(1);
    component.dismissSecret();
    expect(component.reveal()).toBeNull();
  });

  it('does not issue without an explicit action decision', () => {
    allowed = false;
    fixture.componentInstance.ngOnInit();
    fixture.componentInstance.issue(row);
    expect(calls).toEqual([]);
  });

  it('does not reveal malformed data', () => {
    const component = fixture.componentInstance;
    component.issue(row);
    response.next({ temporaryPassword: 'bad', expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });
    response.complete();
    expect(component.reveal()).toBeNull();
    expect(component.issueError()).toBeTruthy();
    expect(calls.length).toBe(1);
  });
  it('does not retry or reveal a secret following a failed issuance request', () => {
    const component = fixture.componentInstance;
    component.issue(row);
    response.error({ status: 503 });
    expect(component.reveal()).toBeNull();
    expect(component.issueError()).toBeTruthy();
    expect(component.issuing()).toBe(false);
    expect(calls).toEqual(['target']);
  });
});
