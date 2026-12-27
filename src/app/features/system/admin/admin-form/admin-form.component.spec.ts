import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { SystemUiAccessService } from '../../../../shared/services/system-ui-access.service';
import { AdminLifecycle, AdminProfile, AdminsService } from '../admins.service';
import { AdminFormComponent } from './admin-form.component';

describe('versioned System account form', () => {
  const view: AdminLifecycle = { id: 'fixture', userName: 'fixture', firstName: 'First', lastName: 'Last',
    email: 'fixture@example.test', isActive: true, isLockedOut: false, version: 'v1' };
  let fixture: ComponentFixture<AdminFormComponent>;
  let current: AdminLifecycle;
  let writes: { id: string; input: AdminProfile }[];
  let states: { id: string; active: boolean; version: string }[];
  let locks: { id: string; locked: boolean; version: string }[];
  let result: Subject<AdminLifecycle>;
  let confirmed: boolean;
  let allowActions: boolean;

  beforeEach(async () => {
    current = view;
    writes = []; states = []; locks = [];
    result = new Subject<AdminLifecycle>();
    confirmed = true;
    allowActions = true;
    await TestBed.configureTestingModule({
      imports: [AdminFormComponent],
      providers: [provideRouter([]), { provide: SystemUiAccessService, useValue: { snapshot: () => of({ schemaVersion: 2, entries: [
          { key: 'system.admins.edit', type: 'PAGE', allowed: true },
          ...['change-state', 'change-lock'].map(action => ({ key: 'system.admins.action.' + action, type: 'ACTION', allowed: allowActions })),
        ] }) } }, { provide: AdminsService, useValue: {
        lifecycle: () => of(current),
        updateProfile: (id: string, input: AdminProfile) => { writes.push({ id, input }); return result; },
        setState: (id: string, active: boolean, version: string) => { states.push({ id, active, version }); return result; },
        setLock: (id: string, locked: boolean, version: string) => { locks.push({ id, locked, version }); return result; },
      } }],
    }).overrideComponent(AdminFormComponent, {
      add: { providers: [{ provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(confirmed) }) } }] },
    }).compileComponents();
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.componentInstance.userId = view.id;
    fixture.componentInstance.ngOnChanges();
    fixture.componentInstance.ngOnInit();
  });

  it('loads the version and saves only the profile, then uses the returned version for lock', () => {
    const component = fixture.componentInstance;
    expect(component.form.controls.userName.disabled).toBe(true);
    component.form.controls.firstName.setValue('Changed');
    component.form.markAsDirty();
    component.changeLock();
    expect(locks.length).toBe(0);
    component.submit();
    component.submit();
    expect(writes).toEqual([{ id: 'fixture', input: {
      firstName: 'Changed', lastName: 'Last', email: 'fixture@example.test', expectedVersion: 'v1',
    } }]);
    result.next({ ...view, firstName: 'Changed', version: 'v2' });
    result.complete();
    expect(component.form.pristine).toBe(true);
    expect(component.form.controls.userName.disabled).toBe(true);
    result = new Subject<AdminLifecycle>();
    component.changeLock();
    expect(locks).toEqual([{ id: 'fixture', locked: true, version: 'v2' }]);
    result.next({ ...view, firstName: 'Changed', version: 'v3', isLockedOut: true });
    result.complete();
    expect(component.account()?.isLockedOut).toBe(true);
  });

  it('keeps state and lock unavailable when the page is allowed but actions are denied', () => {
    allowActions = false;
    fixture.componentInstance.ngOnInit();
    fixture.componentInstance.changeState();
    fixture.componentInstance.changeLock();
    expect(states).toEqual([]);
    expect(locks).toEqual([]);
  });

  it('requires confirmation and reload after a conflict without automatically retrying', () => {
    const component = fixture.componentInstance;
    confirmed = false;
    component.changeState();
    expect(states.length).toBe(0);
    confirmed = true;
    component.changeState();
    expect(states).toEqual([{ id: 'fixture', active: false, version: 'v1' }]);
    result.error({ status: 409 });
    expect(component.needsReload()).toBe(true);
    expect(component.account()?.isActive).toBe(true);
    component.changeState();
    expect(states.length).toBe(1);
    current = { ...view, version: 'v2', isActive: false };
    component.reload();
    expect(component.needsReload()).toBe(false);
    expect(component.account()?.isActive).toBe(false);
    component.changeLock();
    expect(locks.length).toBe(0);
  });
});
