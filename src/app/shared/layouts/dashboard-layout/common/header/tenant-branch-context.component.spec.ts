import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TenantWorkspaceService, WorkspaceBranchContext } from '../../../../services/tenant-workspace.service';
import { TenantBranchContextComponent } from './tenant-branch-context.component';

describe('TenantBranchContextComponent', () => {
  const first = { id: 'main', name: 'مرکزی', isMain: true };
  const second = { id: 'other', name: 'شعبه دوم', isMain: false };
  const state = signal<WorkspaceBranchContext | null>(null);
  const selected: string[] = [];
  beforeEach(() => {
    selected.length = 0;
    state.set(null);
    TestBed.configureTestingModule({
      imports: [TenantBranchContextComponent],
      providers: [{ provide: TenantWorkspaceService, useValue: {
        session: () => ({}), branchContext: state,
        chooseBranch: (id: string) => { selected.push(id); return of(undefined); },
        refreshBranchContext: () => of(undefined),
      } }],
    });
  });
  const context = (items: (typeof first)[], selectedBranchId: string | null): WorkspaceBranchContext =>
    ({ actorId: 'actor', tenantId: 'tenant', items, selectedBranchId });

  it('renders only text, never a menu trigger for one eligible branch even if it is not main', () => {
    state.set(context([second], second.id));
    const fixture = TestBed.createComponent(TenantBranchContextComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(second.name);
    expect(fixture.nativeElement.querySelector('button[aria-label="انتخاب شعبه"]')).toBeNull();
    fixture.componentInstance.choose(second.id);
    expect(selected).toEqual([]);
  });

  it('renders a selection menu only for multiple options and updates to text on revocation', () => {
    state.set(context([first, second], first.id));
    const fixture = TestBed.createComponent(TenantBranchContextComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[aria-label="انتخاب شعبه"]')).not.toBeNull();
    fixture.componentInstance.choose(second.id);
    expect(selected).toEqual([second.id]);
    state.set(context([first], first.id));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[aria-label="انتخاب شعبه"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain(first.name);
    state.set(context([], null));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[aria-label="انتخاب شعبه"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('شعبه‌ای تخصیص نیافته است');
  });
});
