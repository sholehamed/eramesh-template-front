import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { CountWidgetComponent } from '../../../shared/components/count-widget/count-widget.component';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { SubscriptionSnapshot, WorkspaceSubscriptionService } from '../subscription/workspace-subscription.service';
import { WorkspaceOverviewComponent } from './workspace-overview.component';

@Component({ selector: 'app-page-header', template: '' })
class StubHeader {}

@Component({ selector: 'app-count-widget', template: '' })
class StubCount {
  @Input() Title = '';
  @Input() Icon = '';
  @Input() Value = 0;
}

describe('WorkspaceOverviewComponent billing visibility', () => {
  it('does not request for members, shows owner plan and clears it when access is lost', async () => {
    const allowed = signal(false);
    const scope = signal('member:tenant');
    const requests: string[] = [];
    const streams: Subject<SubscriptionSnapshot>[] = [];
    await TestBed.configureTestingModule({
      imports: [WorkspaceOverviewComponent],
      providers: [provideRouter([]),
        { provide: TenantWorkspaceService, useValue: {
          summary: signal({ tenant: { name: 'Workspace' }, mainBranch: null, branchesCount: 0 }),
        }},
        { provide: WorkspaceSubscriptionService, useValue: {
          canRead: allowed, context: scope,
          currentSubscription: (key: string) => {
            requests.push(key);
            const stream = new Subject<SubscriptionSnapshot>();
            streams.push(stream);
            return stream;
          },
        }},
      ],
    }).overrideComponent(WorkspaceOverviewComponent, {
      remove: { imports: [PageHeaderComponent, CountWidgetComponent] },
      add: { imports: [StubHeader, StubCount] },
    }).compileComponents();
    const fixture = TestBed.createComponent(WorkspaceOverviewComponent);
    fixture.detectChanges();
    expect(requests).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('مدیریت اشتراک');
    scope.set('owner:tenant');
    allowed.set(true);
    fixture.detectChanges();
    expect(requests).toEqual(['owner:tenant']);
    const current: SubscriptionSnapshot = {
      status: 'Active', reason: 'verified_subscription_shadow', subscriptionId: 'subscription',
      planVersionId: 'internal-id', planTitle: 'Historical plan', startsAtUtc: '2026-12-28T00:00:00Z',
      endsAtUtc: '2028-01-28T00:00:00Z', hasCommercialEntitlement: true,
      moduleCodes: ['module'], features: [], quotaCodes: [],
    };
    streams[0].next(current);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Historical plan');
    expect(fixture.nativeElement.textContent).not.toContain('internal-id');
    allowed.set(false);
    scope.set('member:tenant');
    fixture.detectChanges();
    expect(requests).toHaveLength(1);
    expect(fixture.nativeElement.textContent).not.toContain('Historical plan');
    expect(fixture.nativeElement.textContent).not.toContain('مدیریت اشتراک');
    scope.set('other-owner:other-tenant');
    allowed.set(true);
    fixture.detectChanges();
    expect(requests).toEqual(['owner:tenant', 'other-owner:other-tenant']);
    streams[0].next(current);
    streams[1].error({ status: 403 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Historical plan');
    expect(fixture.nativeElement.textContent).not.toContain('مدیریت اشتراک');
  });
});
