import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';
import { vi } from 'vitest';
import { RolesService, RolePermissionTreeNode } from '../roles.service';
import { RolePermissionsPageComponent } from './role-permissions-page.component';

describe('RolePermissionsPageComponent', () => {
  let fixture: ComponentFixture<RolePermissionsPageComponent>;
  const nodes: RolePermissionTreeNode[] = [{ id: 'p', type: 'permission', code: 'P.READ', title: 'Read', isActive: true }];
  const getRolePermissionTreeNodes = vi.fn();
  const updateRolePermissions = vi.fn();

  beforeEach(async () => {
    getRolePermissionTreeNodes.mockReset().mockReturnValue(of({ nodes, selectedPermissionIds: [] }));
    updateRolePermissions.mockReset().mockReturnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [RolePermissionsPageComponent],
      providers: [provideRouter([]), { provide: RolesService, useValue: { getRolePermissionTreeNodes, updateRolePermissions } }],
    }).compileComponents();
    fixture = TestBed.createComponent(RolePermissionsPageComponent);
    fixture.componentRef.setInput('roleId', 'test-role');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads the permission tree for the supplied route role', () => {
    expect(getRolePermissionTreeNodes).toHaveBeenCalledWith('test-role');
    expect(fixture.componentInstance.ready).toBe(true);
    expect(fixture.componentInstance.loading).toBe(false);
  });

  it('sends the original baseline and prevents duplicate writes while pending', () => {
    const response = new Subject<void>();
    updateRolePermissions.mockReturnValue(response);
    const page = fixture.componentInstance;
    page.onPermissionSelectionChanged(['p']);
    page.save();
    page.save();
    expect(updateRolePermissions).toHaveBeenCalledTimes(1);
    expect(updateRolePermissions).toHaveBeenCalledWith('test-role', ['p'], []);
    response.next();
    response.complete();
    expect(getRolePermissionTreeNodes).toHaveBeenCalledTimes(2);
  });

  it('blocks saving after a failed read or an invisible assigned permission', () => {
    const page = fixture.componentInstance;
    getRolePermissionTreeNodes.mockReturnValue(throwError(() => ({ status: 403 })));
    page.loadPermissions();
    page.save();
    expect(page.ready).toBe(false);
    getRolePermissionTreeNodes.mockReturnValue(of({ nodes, selectedPermissionIds: ['missing'] }));
    page.loadPermissions();
    page.save();
    expect(page.ready).toBe(false);
    expect(updateRolePermissions).not.toHaveBeenCalled();
  });

  it('blocks repeat requests after a stale baseline conflict until a refresh', () => {
    const page = fixture.componentInstance;
    updateRolePermissions.mockReturnValue(throwError(() => ({ status: 409 })));
    page.onPermissionSelectionChanged(['p']);
    page.save();
    page.save();
    expect(page.ready).toBe(false);
    expect(updateRolePermissions).toHaveBeenCalledTimes(1);
  });
});
