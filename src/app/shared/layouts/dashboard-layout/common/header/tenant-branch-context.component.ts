import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { finalize, Observable } from 'rxjs';
import { TenantWorkspaceService } from '../../../../services/tenant-workspace.service';

@Component({
  selector: 'app-tenant-branch-context',
  imports: [MatButtonModule, MatMenuModule],
  template: `
    @if (workspace.branchContext(); as context) {
      @if (context.items.length === 1) {
        <span class="ms-2">شعبه: {{ context.items[0].name }}</span>
      } @else if (context.items.length > 1) {
        <button mat-button type="button" class="ms-2" [matMenuTriggerFor]="branchMenu"
          [disabled]="busy()" aria-label="انتخاب شعبه">
          {{ selectedName() || 'انتخاب شعبه' }}
          <i class="material-symbols-outlined" aria-hidden="true">expand_more</i>
        </button>
        <mat-menu #branchMenu="matMenu">
          @for (branch of context.items; track branch.id) {
            <button mat-menu-item type="button" (click)="choose(branch.id)" [disabled]="busy()">
              {{ branch.name }} @if (branch.id === context.selectedBranchId) { <span aria-label="شعبه انتخاب شده">✓</span> }
            </button>
          }
        </mat-menu>
      } @else {
        <span class="ms-2" role="status">شعبه‌ای تخصیص نیافته است</span>
      }
    } @else if (workspace.session()) {
      <button mat-button type="button" [disabled]="busy()" (click)="refresh()">دریافت وضعیت شعبه</button>
    }
    @if (error()) { <span role="alert">{{ error() }}</span> }
  `,
})
export class TenantBranchContextComponent {
  readonly workspace = inject(TenantWorkspaceService);
  private readonly destroyRef = inject(DestroyRef);
  readonly busy = signal(false);
  readonly error = signal('');
  selectedName(): string {
    const context = this.workspace.branchContext();
    return context?.items.find(branch => branch.id === context.selectedBranchId)?.name ?? '';
  }
  choose(id: string): void {
    const context = this.workspace.branchContext();
    if (this.busy() || !context || context.items.length < 2 || !context.items.some(branch => branch.id === id) ||
        id === context.selectedBranchId) return;
    this.run(this.workspace.chooseBranch(id));
  }
  refresh(): void {
    if (!this.busy()) this.run(this.workspace.refreshBranchContext());
  }
  private run(request: Observable<void>): void {
    this.busy.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      error: () => this.error.set('وضعیت شعبه تأیید نشد؛ دوباره دریافت کنید.'),
    });
  }
}
