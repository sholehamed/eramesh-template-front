import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';
import { TenantBrandState } from '../../../shared/services/product-configuration.service';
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
          allows: () => false,
        }},
        { provide: WorkspaceWebsiteService, useValue: { read: vi.fn(), readBrand: vi.fn() } },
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

describe('Workspace onboarding checklist', () => {
  const active: SubscriptionSnapshot = {
    status: 'Active', reason: 'verified_subscription_shadow', subscriptionId: 'subscription',
    planVersionId: 'version', planTitle: 'Base', startsAtUtc: '2026-12-28T00:00:00Z', endsAtUtc: '2028-01-28T00:00:00Z',
    hasCommercialEntitlement: false, moduleCodes: [], features: [], quotaCodes: [],
  };
  const draft = { title: 'Business', description: '' };
  const emptySite: WebsiteEditor = { tenantId: 'tenant', version: 'version', draft: null, published: null };
  function setup() {
    const permissions = signal<string[]>([]);
    const scope = signal('member:tenant');
    const summary = signal({ tenant: { name: 'Workspace' }, mainBranch: null, branchesCount: 0,
      profile: { displayName: 'Business', city: 'City', address: 'Address' } });
    const currentSubscription = vi.fn(() => of(active));
    const read = vi.fn(() => of(emptySite));
    const readBrand = vi.fn(() => of<TenantBrandState>({ logoVersion: null, faviconVersion: null }));
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: TenantWorkspaceService, useValue: { summary, allows: (key: string) => permissions().includes(key) } },
      { provide: WorkspaceSubscriptionService, useValue: { context: scope, canRead: () => permissions().includes('TENANT.SUBSCRIPTION.ORDER'),
        currentSubscription } },
      { provide: WorkspaceWebsiteService, useValue: { read, readBrand } },
    ] }).overrideComponent(WorkspaceOverviewComponent, {
      remove: { imports: [PageHeaderComponent, CountWidgetComponent] },
      add: { imports: [StubHeader, StubCount] },
    });
    const fixture = TestBed.createComponent(WorkspaceOverviewComponent);
    return { fixture, page: fixture.componentInstance, permissions, scope, summary, currentSubscription, read, readBrand };
  }
  const ownerPermissions = ['TENANT.SUBSCRIPTION.ORDER', 'TENANT.BUSINESS.UPDATE', 'TENANT.WEBSITE.MANAGE'];
  it('only reads authorized states and computes progress from actual results, not from signup or fallback branding', () => {
    const { fixture, page, permissions, scope, summary, read, readBrand } = setup();
    fixture.detectChanges();
    expect(page.setupSteps()).toEqual([]);
    expect(read).not.toHaveBeenCalled();
    expect(readBrand).not.toHaveBeenCalled();
    permissions.set(ownerPermissions); scope.set('owner:tenant');
    fixture.detectChanges();
    expect(page.setupSteps().map(step => step.status)).toEqual(['done', 'done', 'todo', 'todo', 'todo', 'todo']);
    expect(page.setupPercent()).toBe(33);
    expect(fixture.nativeElement.querySelector('[data-step="publish"] a').getAttribute('href')).toBe('/dashboard/business/website');
    read.mockReturnValue(of({ ...emptySite, draft, published: draft }));
    readBrand.mockReturnValue(of({ logoVersion: 'logo', faviconVersion: 'favicon' }));
    page.reloadWebsite();
    fixture.detectChanges();
    expect(page.setupPercent()).toBe(100);
    summary.update(value => ({ ...value, profile: { ...value.profile, address: '' } }));
    fixture.detectChanges();
    expect(page.setupPercent()).toBe(83);
    permissions.set([]);
    fixture.detectChanges();
    expect(page.setupSteps()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
  });

  it('does not count a pending signup or unverified billing state as activation', () => {
    const { fixture, page, permissions, scope, currentSubscription } = setup();
    currentSubscription.mockReturnValue(of({ ...active, status: 'NotSubscribed', subscriptionId: null, planVersionId: null }));
    permissions.set(['TENANT.SUBSCRIPTION.ORDER']); scope.set('owner:tenant');
    fixture.detectChanges();
    expect(page.setupSteps().map(step => step.status)).toEqual(['todo']);
    expect(page.setupPercent()).toBe(0);
    currentSubscription.mockReturnValue(of({ ...active, status: 'Unavailable' }));
    page.reloadBilling(); fixture.detectChanges();
    expect(page.setupSteps().map(step => step.status)).toEqual(['unknown']);
    expect(page.setupPercent()).toBeNull();
  });

  it('keeps unavailable states unknown, cancels stale reads on tenant change and removes denied actions', () => {
    const { fixture, page, permissions, scope, read, readBrand } = setup();
    const previous = new Subject<WebsiteEditor>();
    read.mockReturnValue(previous);
    permissions.set(ownerPermissions); scope.set('owner:tenant');
    fixture.detectChanges();
    expect(page.setupPercent()).toBeNull();
    expect(page.websiteLoading()).toBe(true);
    read.mockReturnValue(throwError(() => ({ status: 503 })));
    readBrand.mockReturnValue(of({ logoVersion: 'other-logo', faviconVersion: null }));
    scope.set('owner:other');
    fixture.detectChanges();
    previous.next({ ...emptySite, draft, published: draft }); previous.complete();
    fixture.detectChanges();
    expect(page.websiteError()).toBe(true);
    expect(page.setupPercent()).toBeNull();
    expect(page.setupSteps().filter(step => step.status === 'unknown')).toHaveLength(4);
    read.mockReturnValue(throwError(() => ({ status: 403 })));
    page.reloadWebsite(); fixture.detectChanges();
    expect(page.setupSteps().map(step => step.key)).toEqual(['subscription', 'business']);
    expect(fixture.nativeElement.querySelector('[data-step="publish"]')).toBeNull();
  });
});
