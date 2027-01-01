import { DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { PublicWebsiteService, WebsiteResponse } from '../public-website.service';

import { WebsiteHeroComponent } from '../../../shared/components/website-hero/website-hero.component';

@Component({
  selector: 'app-tenant-website',
  imports: [MatButtonModule, MatCardModule, RouterLink, WebsiteHeroComponent],
  templateUrl: './tenant-website.component.html',
  styleUrl: './tenant-website.component.scss',
})
export class TenantWebsiteComponent implements OnInit {
  private readonly website = inject(PublicWebsiteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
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
