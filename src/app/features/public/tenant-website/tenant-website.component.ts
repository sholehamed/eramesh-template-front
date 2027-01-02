import { ProductConfigurationService } from '../../../shared/services/product-configuration.service';
import { DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { PublicWebsiteService, WebsiteResponse } from '../public-website.service';

import { WebsitePageComponent } from '../../../shared/components/website-page/website-page.component';

@Component({
  selector: 'app-tenant-website',
  imports: [MatButtonModule, MatCardModule, WebsitePageComponent],
  templateUrl: './tenant-website.component.html',
  styleUrl: './tenant-website.component.scss',
})
export class TenantWebsiteComponent implements OnInit {
  private readonly website = inject(PublicWebsiteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly product = inject(ProductConfigurationService);
  readonly bff = inject(BffBrowserSessionService);
  readonly response = signal<WebsiteResponse | null>(null);
  readonly state = computed(() => this.response()?.state ?? 'loading');
  readonly content = computed(() => { const response = this.response(); return response?.state === 'published' ? response.content : null; });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.response.set(null);
    this.website.read().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(response => this.response.set(response));
  }

  reloadPage(): void { this.document.defaultView?.location.reload(); }
}
