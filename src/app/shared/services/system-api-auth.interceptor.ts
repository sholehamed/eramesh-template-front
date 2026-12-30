import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';

// Compatibility only for the existing System bearer session. Tenant and
// identity-host authentication remain cookie/CSRF based, with no bearer injection.
export const systemApiAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
  const storage = inject(TokenStorageService);
  const target = new URL(request.url, document.baseURI);
  const api = new URL(environment.apiUrl, document.baseURI);
  const prefix = api.pathname.replace(/\/$/, '').toLowerCase() + '/system/';
  const path = target.pathname.toLowerCase();
  const isUserInfo = request.method === 'GET' && path === prefix + 'auth/userinfo';
  if (target.origin !== document.location.origin || target.origin !== api.origin ||
      !path.startsWith(prefix) || (path.startsWith(prefix + 'auth/') && !isUserInfo) ||
      path.startsWith(prefix + 'captcha') || request.headers.has('Authorization') ||
      storage.getAccountType() !== 'system') return next(request);
  const token = storage.getAccessToken();
  if (!token) return next(request);
  const router = inject(Router);
  return next(request.clone({ setHeaders: { Authorization: 'Bearer ' + token } })).pipe(
    tap({ error: (error: unknown) => {
      // A late response from an earlier login must not clear a newer session.
      // Do not retry writes or treat permission denial (403) as session expiry.
      if (error instanceof HttpErrorResponse && error.status === 401 &&
          storage.getAccountType() === 'system' && storage.getAccessToken() === token) {
        storage.clear();
        void router.navigateByUrl('/system/auth/login');
      }
    } }),
  );
};
