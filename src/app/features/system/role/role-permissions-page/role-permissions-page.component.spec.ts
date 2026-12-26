import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { RolesService } from '../roles.service';
import { RolePermissionsPageComponent } from './role-permissions-page.component';

describe('RolePermissionsPageComponent', () => {
  let fixture: ComponentFixture<RolePermissionsPageComponent>;
  const getRolePermissionTreeNodes = vi.fn(() =>
    of({ nodes: [], selectedPermissionIds: [] }),
  );

  beforeEach(async () => {
    getRolePermissionTreeNodes.mockClear();
    await TestBed.configureTestingModule({
      imports: [RolePermissionsPageComponent],
      providers: [
        provideRouter([]),
        { provide: RolesService, useValue: { getRolePermissionTreeNodes } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RolePermissionsPageComponent);
    fixture.componentRef.setInput('roleId', 'test-role');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads the permission tree for the supplied route role', () => {
    expect(getRolePermissionTreeNodes).toHaveBeenCalledWith('test-role');
    expect(fixture.componentInstance.loading).toBe(false);
  });
});
