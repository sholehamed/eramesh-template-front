import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { PublicWebsiteService, WebsiteState } from '../public-website.service';

@Component({
  selector: 'app-tenant-website',
  imports: [MatButtonModule, MatCardModule, RouterLink],
  templateUrl: './tenant-website.component.html',
  styleUrl: './tenant-website.component.scss',
})
export class TenantWebsiteComponent implements OnInit {
  private readonly website = inject(PublicWebsiteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly state = signal<WebsiteState | 'loading'>('loading');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.state.set('loading');
    this.website.read().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(state => this.state.set(state));
  }

  reloadPage(): void { this.document.defaultView?.location.reload(); }
}
