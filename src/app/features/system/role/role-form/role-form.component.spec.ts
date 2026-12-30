import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RoleFormComponent } from './role-form.component';

describe('RoleFormComponent', () => {
  let component: RoleFormComponent;
  let fixture: ComponentFixture<RoleFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoleFormComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(RoleFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component.roleId).toBeNull();
    expect(component.form.controls.isActive.value).toBe(true);
  });

  it('rejects whitespace and the reserved administrator name', () => {
    const name = component.form.controls.name;
    name.setValue('   ');
    expect(name.hasError('required')).toBe(true);
    name.setValue(' SuperAdmin ');
    expect(name.hasError('reserved')).toBe(true);
    name.setValue('مدیر شعبه');
    expect(name.valid).toBe(true);
  });
});
