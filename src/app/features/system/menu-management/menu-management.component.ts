import { FeedbackService } from '../../../shared/services/feedback.service';
import { FlatTreeControl } from '@angular/cdk/tree';
import { CdkDragDrop, moveItemInArray, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { MatTreeFlatDataSource, MatTreeFlattener, MatTreeModule } from '@angular/material/tree';
import { MenuCategoryDto, MenuDto, MenuCreateCommand, validMenuVersion } from './menu-management.model';
import { MenuApiService } from './menu-management.service';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatListModule } from '@angular/material/list';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ReactiveFormsModule } from '@angular/forms';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { MenuEditorDrawerComponent } from './menu-editor-drawer/menu-editor-drawer.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Observable, Subscription } from 'rxjs';
import { createSystemUiAccessState } from '../../../shared/services/system-ui-access.service';
import { ConfirmDialogComponent, PageHeaderComponent } from '../../../shared/components/grid-components';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MenuCategoryDialogComponent } from './menu-category-dialog/menu-category-dialog.component';

interface MenuFlatNode {
  id: string;
  title: string;
  icon?: string | null;
  order: number;
  level: number;
  expandable: boolean;
  original: MenuDto;
}

@Component({
  
  selector: 'app-menu-management',
  standalone: true,
  templateUrl: './menu-management.component.html',
  styleUrls: ['./menu-management.component.scss'],
  imports: [
    CommonModule,
    MenuEditorDrawerComponent,
    MatSidenavModule,
    MatButtonModule,
    DragDropModule,
    MatTreeModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatListModule,
    MatToolbarModule,
    MatTooltipModule,
    ReactiveFormsModule,
    NgTemplateOutlet,
    MatDialogModule, PageHeaderComponent
  ]
})
export class MenuManagementPage implements OnInit {
  private readonly api = inject(MenuApiService);
  private readonly feedback = inject(FeedbackService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly uiAccess = createSystemUiAccessState();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly treeLoading = signal(false);
  readonly treeValid = signal(false);
  readonly search = signal('');
  private fullTree: MenuDto[] = [];
  readonly menuCount = signal(0);

  showMatches(value: string) {
    this.search.set(value);
    this.treeControl.collapseAll();
    this.dataSource.data = filterMenus(this.fullTree, value);
    this.treeControl.expandAll();
  }

  private menuRequest?: Subscription;
  allows(action: 'create' | 'update' | 'delete' | 'reorder'): boolean {
    return this.uiAccess.allows('system.menu-management.action.' + action);
  }
  readonly validVersion = validMenuVersion;
  canDeleteCategory(category: MenuCategoryDto): boolean {
    return this.allows('delete') && !this.busy() && !this.loading() && category.hasMenus === false && validMenuVersion(category.rowVersion);
  }
  canReorder(): boolean {
    return !this.search().trim() && !this.loading() && this.allows('reorder') && !this.busy() && !this.treeLoading() && this.treeValid() &&
      (this.treeControl.dataNodes ?? []).every(n => validMenuVersion(n.original.rowVersion) && (!n.expandable || this.treeControl.isExpanded(n)));
  }

  categories = signal<MenuCategoryDto[]>([]);
  selectedCategory = signal<MenuCategoryDto | null>(null);
  selectedMenu = signal<MenuDto | null>(null);

  loading = signal(false);
  drawerMode = signal<'create-root' | 'create-child' | 'edit' | null>(null);

  private transformer = (node: MenuDto, level: number): MenuFlatNode => ({
    id: node.id,
    title: node.title,
    icon: node.icon,
    order: node.order,
    level,
    expandable: !!node.children?.length,
    original: node,
  });

  treeControl = new FlatTreeControl<MenuFlatNode>(
    node => node.level,
    node => node.expandable
  );

  treeFlattener = new MatTreeFlattener<MenuDto, MenuFlatNode>(
    this.transformer,
    node => node.level,
    node => node.expandable,
    node => node.children ?? []
  );

  dataSource = new MatTreeFlatDataSource(this.treeControl, this.treeFlattener);

  hasChild = (_: number, node: MenuFlatNode) => node.expandable;

  ngOnInit() {
    this.uiAccess.load();
    this.loadCategories();
  }

  loadCategories(clearError = true) {
    if (this.loading() || this.busy()) return;
    this.treeValid.set(false);
    this.menuRequest?.unsubscribe();
    this.loading.set(true);
    if (clearError) this.error.set('');
    this.api.getCategories().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: categories => {
        const ordered = [...categories].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        this.categories.set(ordered);
        const selected = ordered.find(x => x.id === this.selectedCategory()?.id) ?? ordered[0];
        if (selected) this.selectCategory(selected, true);
        else { this.selectedCategory.set(null); this.dataSource.data = []; this.closeDrawer(); }
      },
      error: () => { this.categories.set([]); this.selectedCategory.set(null); this.dataSource.data = []; this.error.set('دریافت دسته‌بندی‌ها ناموفق بود.'); },
    });
  }

  selectCategory(category: MenuCategoryDto, refresh = false) {
    if (this.busy() || (!refresh && this.loading())) return;
    if (!refresh && this.selectedCategory()?.id === category.id && this.treeValid()) return;
    if (!refresh) this.error.set('');
    if (this.selectedCategory()?.id !== category.id) this.search.set('');
    this.closeDrawer();
    this.selectedCategory.set(category);
    this.loadMenus(category.id);
  }

  loadMenus(categoryId: string) {
    if (this.selectedCategory()?.id !== categoryId) return;
    this.menuRequest?.unsubscribe();
    this.treeValid.set(false);
    this.treeLoading.set(true);
    this.fullTree = [];
    this.menuCount.set(0);
    this.dataSource.data = [];
    this.menuRequest = this.api.getMenusByCategory(categoryId).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.treeLoading.set(false)),
    ).subscribe({
      next: menus => {
        try {
          this.fullTree = buildMenuTree(menus, categoryId);
          this.menuCount.set(menus.length);
          this.showMatches(this.search());
          this.treeValid.set(true);
        } catch { this.error.set('ساختار منو معتبر نیست؛ امکان ویرایش وجود ندارد.'); }
      },
      error: () => this.error.set('دریافت منوها ناموفق بود.'),
    });
  }

  createRootMenu() {
    if (!this.allows('create') || !this.selectedCategory() || this.busy() || this.treeLoading() || !this.treeValid()) return;
    this.selectedMenu.set(null);
    this.error.set('');
    this.drawerMode.set('create-root');
  }

  createChildMenu(node: MenuFlatNode) {
    if (!this.allows('create') || this.busy() || this.treeLoading()) return;
    this.selectedMenu.set(node.original);
    this.error.set('');
    this.drawerMode.set('create-child');
  }

  editMenu(node: MenuFlatNode) {
    if (!this.allows('update') || this.busy() || this.treeLoading() || !validMenuVersion(node.original.rowVersion)) return;
    this.selectedMenu.set(node.original);
    this.error.set('');
    this.drawerMode.set('edit');
  }

  openCategoryDialog(category?: MenuCategoryDto) {
    if (!this.allows(category ? 'update' : 'create') || this.busy() || this.loading() || (category && !validMenuVersion(category.rowVersion))) return;
    const dialog = this.dialog.open(MenuCategoryDialogComponent, { width: '400px', data: category ?? null });
    const needsReload = dialog.componentInstance.needsReload;
    dialog.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
        if (saved !== true && !needsReload()) return;
        if (saved === true) this.feedback.show('success', 'دسته‌بندی ذخیره شد.');
        this.loadCategories();
      });
  }

  deleteCategory(category: MenuCategoryDto) {
    if (!this.canDeleteCategory(category)) return;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'حذف دسته‌بندی', message: `دسته‌بندی خالی «${category.title}» حذف شود؟`, destructive: true, acceptLabel: 'حذف', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(confirmed => {
      if (confirmed !== true || !this.canDeleteCategory(category)) return;
      this.busy.set(true);
      this.error.set('');
      this.api.deleteCategory(category.id, category.rowVersion!).pipe(
        takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)),
      ).subscribe({
        next: () => { this.feedback.show('success', 'دسته‌بندی حذف شد.'); this.busy.set(false); this.loadCategories(); },
        error: err => {
          this.error.set(err.status === 409 ? 'دسته‌بندی تغییر کرده یا دارای منو است.' : 'حذف دسته‌بندی تأیید نشد.');
          this.busy.set(false);
          this.loadCategories(false);
        },
      });
    });
  }

  onMenuSaved(command: MenuCreateCommand) {
    const category = this.selectedCategory();
    const mode = this.drawerMode();
    const target = this.selectedMenu();
    if (!category || !mode || this.busy() || this.treeLoading() || !this.treeValid() || !this.allows(mode === 'edit' ? 'update' : 'create')) return;
    if (mode === 'edit' && (!target || !validMenuVersion(target.rowVersion))) return;
    this.error.set('');
    const payload = { ...command, categoryId: category.id, parentId: mode === 'edit' ? target?.parentId ?? null : mode === 'create-child' ? target?.id ?? null : null };
    this.busy.set(true);
    const request: Observable<unknown> = mode === 'edit' ? this.api.updateMenu(target!.id, { ...payload, expectedVersion: target!.rowVersion }) : this.api.createMenu(payload);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.feedback.show('success', 'منو ذخیره شد.'); this.closeDrawer(); this.busy.set(false); this.loadCategories(); },
      error: err => {
        if (err.status === 409 || err.status === 404) {
          this.closeDrawer(); this.error.set('منو تغییر کرده است؛ اطلاعات تازه را بررسی کنید.'); this.loadMenus(category.id);
        } else this.error.set('ذخیره منو تأیید نشد.');
      },
    });
  }

  closeDrawer() {
    this.drawerMode.set(null);
    this.selectedMenu.set(null);
  }

  dropMenu(event: CdkDragDrop<MenuFlatNode[]>) {
    const category = this.selectedCategory();
    if (!category || !this.canReorder() || event.previousIndex === event.currentIndex) return;
    const flat = this.treeControl.dataNodes;
    const dragged = flat[event.previousIndex], dropped = flat[event.currentIndex];
    if (!dragged || !dropped) return;
    const parentId = dragged.original.parentId ?? null;
    if (parentId !== (dropped.original.parentId ?? null)) {
      this.feedback.show('warning', 'جابه‌جایی بین والدهای مختلف مجاز نیست.');
      return;
    }
    const siblings = [...this.getSiblingCollection(this.dataSource.data, parentId)];
    const from = siblings.findIndex(x => x.id === dragged.id), to = siblings.findIndex(x => x.id === dropped.id);
    if (from < 0 || to < 0) return;
    moveItemInArray(siblings, from, to);
    this.error.set('');
    this.busy.set(true);
    this.api.reorderMenus({ categoryId: category.id, items: siblings.map((x, index) => ({ id: x.id, parentId, order: index + 1, expectedVersion: x.rowVersion })) })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.feedback.show('success', 'ترتیب منوها ذخیره شد.'); this.loadMenus(category.id); },
        error: () => { this.feedback.show('error', 'مرتب‌سازی تأیید نشد.'); this.loadMenus(category.id); },
      });
  }

  private getSiblingCollection(nodes: MenuDto[], parentId: string | null): MenuDto[] {
  if (parentId === null) {
    return nodes;
  }

  const parent = this.findNodeById(nodes, parentId);
  return parent?.children ?? [];
}
private findNodeById(nodes: MenuDto[], id: string): MenuDto | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    const found = this.findNodeById(node.children ?? [], id);
    if (found) {
      return found;
    }
  }

  return null;
}
  deleteMenu(node: MenuFlatNode) {
    const category = this.selectedCategory();
    if (!category || node.expandable || !this.allows('delete') || this.busy() || !validMenuVersion(node.original.rowVersion)) return;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'حذف منو', message: `منوی «${node.title}» حذف شود؟`, destructive: true, acceptLabel: 'حذف', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(confirmed => {
      if (confirmed !== true || this.selectedCategory()?.id !== category.id || !this.allows('delete') || this.busy()) return;
      this.error.set('');
      this.busy.set(true);
      this.api.deleteMenu(node.id, node.original.rowVersion!).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.feedback.show('success', 'منو حذف شد.'); this.busy.set(false); this.loadCategories(); },
        error: () => { this.error.set('حذف منو تأیید نشد؛ تغییرات و زیرمنوها را بررسی کنید.'); this.loadMenus(category.id); },
      });
    });
  }
}

// The category endpoint returns flat rows; derive the tree only after
// validating unique identifiers, category boundaries and parent chains.
export function buildMenuTree(rows: MenuDto[], categoryId: string): MenuDto[] {
  const nodes = new Map<string, MenuDto>();
  for (const row of rows) {
    if (!row.id || row.categoryId !== categoryId || nodes.has(row.id)) throw new Error('Invalid menu row');
    nodes.set(row.id, { ...row, children: [] });
  }
  for (const node of nodes.values()) {
    let parentId = node.parentId;
    const visited = new Set([node.id]);
    while (parentId) {
      const parent = nodes.get(parentId);
      if (!parent || visited.has(parentId)) throw new Error('Invalid menu hierarchy');
      visited.add(parentId);
      parentId = parent.parentId;
    }
  }
  const roots: MenuDto[] = [];
  for (const node of nodes.values()) {
    if (node.parentId) nodes.get(node.parentId)!.children!.push(node);
    else roots.push(node);
  }
  const sort = (items: MenuDto[]) => items.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  for (const node of nodes.values()) sort(node.children!);
  return sort(roots);
}

function normalizeSearch(value: string): string {
  return value.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]+/g, ' ');
}

// A matching parent keeps its complete subtree, including its deletion guard.
export function filterMenus(nodes: MenuDto[], value: string): MenuDto[] {
  const query = normalizeSearch(value);
  if (!query) return nodes;
  const visit = (items: MenuDto[]): MenuDto[] => items.flatMap(item => {
    if ([item.title, item.route, item.externalUrl].some(text => text && normalizeSearch(text).includes(query))) {
      return [item];
    }
    const children = visit(item.children ?? []);
    return children.length ? [{ ...item, children }] : [];
  });
  return visit(nodes);
}
