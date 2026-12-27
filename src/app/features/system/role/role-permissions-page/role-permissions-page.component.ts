import { Component, DestroyRef, inject, input, OnChanges, signal, SimpleChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';
import { RolePermissionTreeComponent } from '../role-permission-tree/role-permission-tree.component';
import { RolePermissionTreeNode, RolesService } from '../roles.service';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatButtonModule } from '@angular/material/button';
import { PageHeaderComponent } from '../../../../shared/components/form-components';

@Component({
  selector: 'app-role-permissions-page',
  templateUrl: './role-permissions-page.component.html',
  styleUrls: ['./role-permissions-page.component.scss'],
  imports: [MatIconModule, RolePermissionTreeComponent, MatProgressBarModule, MatButtonModule, PageHeaderComponent],
})
export class RolePermissionsPageComponent implements OnChanges {
  private readonly service = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private writeRequest?: Subscription;
  private baseline: string[] = [];
  roleId = input.required<string>();
  nodes = signal<RolePermissionTreeNode[]>([]);
  selectedPermissionIds = signal<string[]>([]);
  loading = false;
  saving = false;
  ready = false;
  error = '';
  success = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['roleId']) {
      this.writeRequest?.unsubscribe();
      this.success = '';
      this.loadPermissions();
    }
  }

  loadPermissions(): void {
    this.request?.unsubscribe();
    this.ready = false;
    this.loading = true;
    this.error = '';
    this.nodes.set([]);
    this.selectedPermissionIds.set([]);
    this.baseline = [];
    this.request = this.service.getRolePermissionTreeNodes(this.roleId())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false))
      .subscribe({
        next: result => {
          const available = new Set<string>();
          const visit = (node: RolePermissionTreeNode): void => {
            if (node.type === 'permission' && node.isActive) available.add(node.id);
            node.children?.forEach(visit);
          };
          result.nodes.forEach(visit);
          this.nodes.set(result.nodes);
          this.baseline = [...result.selectedPermissionIds];
          this.selectedPermissionIds.set([...this.baseline]);
          this.ready = this.baseline.every(id => available.has(id));
          if (!this.ready) this.error = 'برخی مجوزهای تخصیص‌یافته غیرفعال یا ناموجود هستند. برای جلوگیری از حذف ناخواسته، ذخیره مسدود است.';
        },
        error: err => this.error = err.status === 401 || err.status === 403 ?
          'دسترسی به مجوزهای این نقش مجاز نیست.' : 'دریافت مجوزهای نقش ناموفق بود.',
      });
  }

  get dirty(): boolean {
    const current = new Set(this.selectedPermissionIds());
    return current.size !== this.baseline.length || this.baseline.some(id => !current.has(id));
  }

  save(): void {
    if (!this.ready || this.loading || this.saving || !this.dirty) return;
    this.saving = true;
    this.error = '';
    this.success = '';
    this.writeRequest = this.service.updateRolePermissions(this.roleId(), [...this.selectedPermissionIds()], [...this.baseline])
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false))
      .subscribe({
        next: () => { this.success = 'مجوزهای نقش ذخیره شد.'; this.loadPermissions(); },
        error: err => {
          this.ready = false;
          this.error = err.status === 409 ? 'مجوزهای نقش تغییر کرده‌اند؛ ابتدا فهرست را دوباره بارگیری کنید.' :
            'ذخیره تأیید نشد؛ برای بررسی وضعیت، فهرست را دوباره بارگیری کنید.';
        },
      });
  }

  onPermissionSelectionChanged(permissionIds: string[]): void {
    if (this.ready && !this.loading && !this.saving) this.selectedPermissionIds.set(permissionIds);
  }
}
