import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { ProductConfigurationService } from '../../shared/services/product-configuration.service';

export function isPlatformWebsiteHost(host: string, baseDomain: string): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/\.$/, '');
  const domain = normalize(baseDomain);
  return !!domain && [domain, 'www.' + domain].includes(normalize(host));
}

export const platformWebsiteGuard: CanMatchFn = () => {
  const product = inject(ProductConfigurationService);
  return product.status() === 'ready' &&
    isPlatformWebsiteHost(inject(DOCUMENT).location.hostname, product.config().workspaceBaseDomain);
};
