import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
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
  if (target.origin !== document.location.origin || target.origin !== api.origin ||
      !path.startsWith(prefix) || path.startsWith(prefix + 'auth/') ||
      path.startsWith(prefix + 'captcha') || request.headers.has('Authorization') ||
      storage.getAccountType() !== 'system') return next(request);
  const token = storage.getAccessToken();
  return next(token ? request.clone({ setHeaders: { Authorization: 'Bearer ' + token } }) : request);
};
