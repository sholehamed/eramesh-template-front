import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ProductConfigurationService } from './product-configuration.service';

describe('ProductConfigurationService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('loads public brand settings from the same origin and applies the title', async () => {
    const service = TestBed.inject(ProductConfigurationService);
    const load = service.load();
    TestBed.inject(HttpTestingController).expectOne('/api/public/product').flush({
      key: 'sample', displayName: 'Sample', workspaceBaseDomain: 'example.test',
      logoLight: '/brand/light.svg', logoDark: null, favicon: null,
    });
    await load;
    expect(service.status()).toBe('ready');
    expect(service.config().key).toBe('sample');
    expect(service.logoFor(true)).toBe('/brand/light.svg');
    service.rejectLogo('/brand/light.svg');
    expect(service.logoFor(false)).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Sample');
  });

  it('rejects external image paths and retains only a generic presentation', async () => {
    const service = TestBed.inject(ProductConfigurationService);
    const load = service.load();
    TestBed.inject(HttpTestingController).expectOne('/api/public/product').flush({
      key: 'sample', displayName: 'Sample', workspaceBaseDomain: 'example.test',
      logoLight: '//example.test/logo.png', logoDark: null, favicon: null,
    });
    await load;
    expect(service.status()).toBe('unavailable');
    expect(service.config().logoLight).toBeNull();
    expect(service.config().displayName).toBe('EraMesh');
  });
});
