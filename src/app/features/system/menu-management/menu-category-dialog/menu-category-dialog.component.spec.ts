import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MenuCategoryDialogComponent } from './menu-category-dialog.component';

describe('MenuCategoryDialogComponent', () => {
  let component: MenuCategoryDialogComponent;
  let fixture: ComponentFixture<MenuCategoryDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuCategoryDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: null },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuCategoryDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('creates a new category and does not attempt update for null dialog data', () => {
    component.form.setValue({ title: 'New', order: 1, isActive: true });
    component.save();
    component.save();
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne(r => r.url.endsWith('/system/MenuCategories'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'New', order: 1, isActive: true });
    req.flush('fixture');
    http.verify();
  });
});
