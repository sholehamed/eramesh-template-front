import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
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

  logoFor(dark: boolean): string | null {
    const { logoLight, logoDark } = this.config();
    const choices = dark ? [logoDark, logoLight] : [logoLight, logoDark];
    return choices.find(path => path && !this.brokenLogos().includes(path)) ?? null;
  }

  rejectLogo(path: string): void {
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
      if (this.config().favicon === path) link.href = path;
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
