import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../services/auth.service';
import { TenantWorkspaceService } from '../../../../services/tenant-workspace.service';
import { HeaderComponent } from './header.component';

describe('Workspace header logout', () => {
  for (const expired of [false, true]) {
    it('does not re-enter BFF immediately after logout: expired=' + expired, () => {
      const clear = vi.fn();
      const logout = vi.fn(() => expired ? throwError(() => new HttpErrorResponse({ status: 401 })) : of(undefined));
      TestBed.configureTestingModule({ providers: [provideRouter([]),
        { provide: AuthService, useValue: {} },
        { provide: TenantWorkspaceService, useValue: { clear, logout } },
      ] });
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(HeaderComponent);
      fixture.componentInstance.scope = 'tenant';
      fixture.componentInstance.logoutWorkspace();
      expect(logout).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/auth/login'], {
        replaceUrl: true, queryParams: { workspaceStatus: 'signed-out' },
      });
      if (expired) expect(clear).toHaveBeenCalledTimes(1);
    });
  }
});
