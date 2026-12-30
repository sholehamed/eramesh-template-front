import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SidebarMenuService } from './sidebar-menu.service';

describe('System sidebar navigation', () => {
  it('uses the current principal without sending a role or tenant', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const menu = TestBed.inject(SidebarMenuService);
    menu.getMyNavigation().subscribe(sections => expect(sections).toEqual([]));
    http.expectOne({ method: 'GET', url: '/api/system/Menus/me' }).flush([]);
    http.verify();
  });
});
