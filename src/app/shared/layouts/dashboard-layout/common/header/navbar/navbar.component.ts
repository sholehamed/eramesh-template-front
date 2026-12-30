import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';

interface NavigationItem {
  title: string;
  route?: string | null;
  icon?: string | null;
  childs?: readonly NavigationItem[] | null;
}

@Component({
  selector: 'app-navbar',
  imports: [RouterLinkActive, RouterLink, MatButtonModule, MatMenuModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss'
})
export class NavbarComponent {
  readonly sections = input.required<readonly {title: string; items: readonly NavigationItem[]}[]>();
  readonly loading = input(false);
  readonly failed = input(false);
  readonly retry = output<void>();
  private readonly router = inject(Router);

  readonly groups = computed(() => {
    this.router.lastSuccessfulNavigation();
    const active = (item: NavigationItem): boolean => !!item.route &&
      this.router.isActive(item.route, {
        paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored'
      });
    return this.sections().map(section => ({
      title: section.title,
      items: section.items.filter(item => item.route || item.childs?.some(child => child.route))
        .map(item => ({ ...item, children: item.childs?.filter(child => child.route) ?? [] }))
    })).filter(group => group.items.length).map(group => ({
      ...group, active: group.items.some(item => item.children.length ? item.children.some(active) : active(item))
    }));
  });
}
