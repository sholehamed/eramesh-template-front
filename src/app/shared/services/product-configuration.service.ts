import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal, computed } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProductConfiguration {
  key: string;
  displayName: string;
  workspaceBaseDomain: string;
  logoLight: string | null;
  logoDark: string | null;
  favicon: string | null;
}

export interface TenantBrandState { logoVersion: string | null; faviconVersion: string | null; }
export type TenantBrandSlot = 'logo' | 'favicon';
export const brandEndpoint = environment.apiUrl + '/public/website/brand';
export function validTenantBrand(value: TenantBrandState): boolean {
  const valid = (id: unknown) => id === null || (typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
  return !!value && valid(value.logoVersion) && valid(value.faviconVersion);
}

const genericBrand: ProductConfiguration = {
  key: 'eramesh', displayName: 'EraMesh', workspaceBaseDomain: '',
  logoLight: null, logoDark: null, favicon: null,
};

const safeAsset = (value: string | null): boolean =>
  value === null || (typeof value === 'string' && value.length <= 256 &&
    /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(png|webp|svg|ico|jpg|jpeg)$/i.test(value));

@Injectable({ providedIn: 'root' })
export class ProductConfigurationService {
  private readonly http = inject(HttpClient);
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<ProductConfiguration>(genericBrand);
  private readonly state = signal<'loading' | 'ready' | 'unavailable'>('loading');
  readonly config = this.current.asReadonly();
  readonly status = this.state.asReadonly();

  private readonly brokenLogos = signal<readonly string[]>([]);

  private readonly brand = signal<TenantBrandState | null>(null);
  readonly tenantBrand = this.brand.asReadonly();
  private readonly failedTenantLogo = signal<string | null>(null);
  readonly tenantLogo = computed(() => {
    const version = this.brand()?.logoVersion;
    return version && version !== this.failedTenantLogo() ? brandEndpoint + '/logo?v=' + version : null;
  });

  private isTenantHost(): boolean {
    const domain = this.config().workspaceBaseDomain;
    const host = this.document.location?.hostname.toLowerCase() ?? '';
    if (!domain || !host.endsWith('.' + domain)) return false;
    const slug = host.slice(0, -domain.length - 1);
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !['www', 'identity'].includes(slug);
  }

  async loadTenantBrand(): Promise<void> {
    if (!this.isTenantHost()) return;
    try {
      const value = await firstValueFrom(this.http.get<TenantBrandState>(brandEndpoint).pipe(timeout(3000)));
      if (!validTenantBrand(value)) throw new Error('Invalid tenant brand');
      this.applyTenantBrand(value);
    } catch { this.brand.set(null); this.applyIcon(this.config().favicon); }
  }

  applyTenantBrand(value: TenantBrandState): void {
    if (!this.isTenantHost() || !validTenantBrand(value)) return;
    this.brand.set(value);
    this.failedTenantLogo.set(null);
    const link = this.document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link || !value.faviconVersion) { this.applyIcon(this.config().favicon); return; }
    const version = value.faviconVersion;
    const path = brandEndpoint + '/favicon?v=' + version;
    const image = this.document.createElement('img');
    image.onload = () => {
      if (this.brand()?.faviconVersion === version) {
        link.removeAttribute('type');
        link.href = path;
      }
    };
    image.onerror = () => { if (this.brand()?.faviconVersion === version) this.applyIcon(this.config().favicon); };
    image.src = path;
  }

  logoFor(dark: boolean): string | null {
    const { logoLight, logoDark } = this.config();
    const choices = dark ? [logoDark, logoLight] : [logoLight, logoDark];
    return choices.find(path => path && !this.brokenLogos().includes(path)) ?? null;
  }

  rejectLogo(path: string): void {
    if (path === this.tenantLogo()) this.failedTenantLogo.set(this.brand()?.logoVersion ?? null);
    if (path === this.config().logoLight || path === this.config().logoDark) {
      this.brokenLogos.update(paths => paths.includes(path) ? paths : [...paths, path]);
    }
  }

  private applyIcon(path: string | null): void {
    const link = this.document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    link.removeAttribute('type');
    link.href = '/brand/mark.svg';
    if (!path) return;
    const image = this.document.createElement('img');
    image.onload = () => {
      if (this.config().favicon === path && link.getAttribute('href') === '/brand/mark.svg') link.href = path;
    };
    image.src = path;
  }

  async load(): Promise<void> {
    try {
      const value = await firstValueFrom(this.http.get<ProductConfiguration>(
        environment.apiUrl + '/public/product').pipe(timeout(5000)));
      if (!value || typeof value.key !== 'string' || typeof value.displayName !== 'string' ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.key) || value.key.length > 40 ||
          !value.displayName.trim() || value.displayName.length > 100 ||
          typeof value.workspaceBaseDomain !== 'string' || !value.workspaceBaseDomain ||
          !safeAsset(value.logoLight) || !safeAsset(value.logoDark) || !safeAsset(value.favicon)) {
        throw new Error('Invalid public brand configuration');
      }
      this.current.set(value);
      this.title.setTitle(value.displayName);
      this.brokenLogos.set([]);
      this.applyIcon(value.favicon);
      this.state.set('ready');
      void this.loadTenantBrand();
    } catch {
      // Only presentation falls back. No default authorization, tenant scope,
      // API host, credentials or feature entitlements are manufactured.
      this.current.set(genericBrand);
      this.applyIcon(null);
      this.title.setTitle(genericBrand.displayName);
      this.state.set('unavailable');
      console.warn('Public product configuration unavailable; using generic presentation.');
    }
  }
}
