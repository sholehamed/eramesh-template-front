import { Routes } from '@angular/router';
import { PublicLayoutComponent } from '../../shared/layouts/public-layout/public-layout.component';

export default [
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./home/home.component').then(x => x.HomeComponent) },
      { path: 'start', loadChildren: () => import('./signup-checkout/routes-snippet').then(x=>x.routes) },
    ],
  },
] as Routes;
