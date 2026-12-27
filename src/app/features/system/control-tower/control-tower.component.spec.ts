import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SystemUiAccessService } from '../../../shared/services/system-ui-access.service';
import { ControlTowerComponent } from './control-tower.component';
import { ControlTowerService } from './control-tower.service';

describe('Control Tower UI permission', () => {
  it('does not request trace until both decisions are allowed and handles denial', () => {
    let allowed = false;
    let calls = 0;
    TestBed.configureTestingModule({
      imports: [ControlTowerComponent],
      providers: [
        provideRouter([]),
        { provide: SystemUiAccessService, useValue: { snapshot: () => of({ schemaVersion: 2, entries: [
          { key: 'system.control-tower', type: 'PAGE', allowed: true },
          { key: 'system.control-tower.action.read-trace', type: 'ACTION', allowed },
        ] }) } },
        { provide: ControlTowerService, useValue: { readTrace: () => { calls++; return throwError(() => ({ status: 403 })); } } },
      ],
    });
    const fixture = TestBed.createComponent(ControlTowerComponent);
    const component = fixture.componentInstance;
    component.ngOnInit();
    component.form.controls.traceId.setValue('a'.repeat(32));
    component.search();
    expect(calls).toBe(0);
    allowed = true;
    component.uiAccess.load();
    allowed = false; // fresh snapshot rejects revoked action before request
    component.search();
    expect(calls).toBe(0);
    allowed = true;
    component.uiAccess.load();
    component.search();
    expect(calls).toBe(1);
    expect(component.result()).toBeNull();
    expect(component.error()).toContain('مجوز');
    expect(component.loading()).toBe(false);
  });
});
