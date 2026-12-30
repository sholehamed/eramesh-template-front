import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

interface Breadcrumb {
  label: string;
  url: string;
}

@Component({
  selector: 'app-breadcrumb',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './breadcrumb.component.html',
  styleUrl: './breadcrumb.component.scss',
})
export class BreadcrumbComponent {
  private readonly route = inject(ActivatedRoute);
  readonly breadcrumbs = toSignal(inject(Router).events.pipe(
    filter(event => event instanceof NavigationEnd),
    startWith(null),
    map(() => this.buildTrail()),
  ), { requireSync: true });

  private buildTrail(): Breadcrumb[] {
    const items: Breadcrumb[] = [];
    let url = '';
    for (let child = this.route.root.firstChild; child; child = child.firstChild) {
      const path = child.snapshot.url.map(segment => segment.path).join('/');
      if (path) url += '/' + path;
      const label = child.routeConfig?.data?.['breadcrumb']?.trim();
      const previous = items.at(-1);
      if (label && (previous?.label !== label || previous?.url !== url)) {
        items.push({ label, url });
      }
    }
    return items;
  }
}
