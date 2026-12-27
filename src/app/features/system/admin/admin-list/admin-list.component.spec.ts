import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { TokenStorageService } from '../../../../shared/services/token-storage.service';
import { AdminRow, AdminsService, InitialPassword } from '../admins.service';
import { AdminListComponent } from './admin-list.component';

describe('System credential issuance UI', () => {
  let fixture: ComponentFixture<AdminListComponent>;
  let response: Subject<InitialPassword>;
  let calls: string[];
  let confirmed: boolean;
  const row: AdminRow = { id: 'target', userName: 'target', firstName: 'First', lastName: 'Last', email: 'fixture@example.test', isActive: false, isLockedOut: false };
  beforeEach(async () => {
    response = new Subject<InitialPassword>();
    calls = [];
    confirmed = true;
    await TestBed.configureTestingModule({
      imports: [AdminListComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(confirmed) }) } },
        { provide: TokenStorageService, useValue: { getUserSub: () => 'self' } },
        { provide: AdminsService, useValue: { issueInitialPassword: (id: string) => { calls.push(id); return response; } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminListComponent);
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

  it('does not reveal malformed data or retry an uncertain call', () => {
    const component = fixture.componentInstance;
    component.issue(row);
    response.next({ temporaryPassword: 'bad', expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });
    response.complete();
    expect(component.reveal()).toBeNull();
    expect(component.issueError()).toBeTruthy();
    expect(calls.length).toBe(1);
  });
});
