import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { systemApiAuthInterceptor } from './shared/services/system-api-auth.interceptor';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { routes } from './app.routes';
import { InvitationActivationService } from './shared/services/invitation-activation.service';
import { ProductConfigurationService } from './shared/services/product-configuration.service';
import moment from 'moment';
import { provideJalaliDateAdapter } from './shared/util/JalaliDateAdapter';

moment.locale('fa');
(moment as any).loadPersian?.({ dialect: 'persian-modern', usePersianDigits: true });

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([systemApiAuthInterceptor])),
    // Capture and remove the email fragment before initial router navigation.
    provideAppInitializer(() => inject(InvitationActivationService).captureFromLocation()),
    provideAppInitializer(() => inject(ProductConfigurationService).load()),
    provideRouter(routes,
      withComponentInputBinding(),
      withRouterConfig({
        paramsInheritanceStrategy:'always'
      })
    ),
        provideJalaliDateAdapter(),


  ]
};
