import { Routes } from '@angular/router';
import { PublicLayoutComponent } from '../../shared/layouts/public-layout/public-layout.component';
import { platformWebsiteGuard } from './platform-host.guard';

const loadTenantWebsite = () => import('./tenant-website/tenant-website.component').then(x => x.TenantWebsiteComponent);

export default [
  {
    path: '',
    component: PublicLayoutComponent,
    canMatch: [platformWebsiteGuard],
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./home/home.component').then(x => x.HomeComponent) },
      { path: 'start', loadChildren: () => import('./signup-checkout/routes-snippet').then(x=>x.routes) },
    ],
  },
  { path: '', pathMatch: 'full', loadComponent: loadTenantWebsite },
  {
    path: 'start',
    children: [
      { path: '', pathMatch: 'full', loadComponent: loadTenantWebsite },
      { path: ':plan', loadComponent: loadTenantWebsite },
    ],
  },
] as Routes;
