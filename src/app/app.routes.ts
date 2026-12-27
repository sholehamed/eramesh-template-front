import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadChildren: () => import('./features/public/public.routes').then((x) => x.default),
  },
  {
    path: 'dashboard',
    loadChildren: () => import('./features/app/app.routes').then(x => x.default),
  },
  {
    path: 'system',
    loadChildren: () => import('./features/system/system.routes').then((x) => x.default),
  },
  {
    path: 'auth',
    children: [
      { path: 'login', loadComponent: () => import('./shared/pages/auth/sign-in/sign-in.component').then(x => x.SignInComponent), data: { login_context: 'tenant' } },
      { path: 'activate', loadComponent: () => import('./shared/pages/auth/activate/activate.component').then(x => x.ActivateComponent) },
    ],
  },
];
