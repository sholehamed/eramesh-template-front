import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TenantsService } from '../../tenants.service';
import { TenantOverviewComponent } from './tenant-overview.component';

describe('TenantOverviewComponent', () => {
  let component: TenantOverviewComponent;
  let fixture: ComponentFixture<TenantOverviewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TenantOverviewComponent],
      providers: [provideRouter([]),
        { provide: ActivatedRoute, useValue: { pathFromRoot: [{ paramMap: of(convertToParamMap({ tenantId: 'fixture' })) }] } },
        { provide: TenantsService, useValue: { getById: () => of({ id: 'fixture', name: 'Test tenant', slug: 'fixture', isActive: true, isMaster: false }) } }],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantOverviewComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    component.ngOnInit();
    expect(component.tenant()?.name).toBe('Test tenant');
    expect(component.loading()).toBe(false);
  });
});
