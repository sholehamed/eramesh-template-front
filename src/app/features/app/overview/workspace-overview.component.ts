import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { CountWidgetComponent } from '../../../shared/components/count-widget/count-widget.component';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

@Component({
  selector: 'app-workspace-overview',
  imports: [PageHeaderComponent, CountWidgetComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    @if (workspace.summary(); as summary) {
      <div class="row">
        <div class="col-md-8">
          <mat-card class="mb-25 border-radius">
            <mat-card-header><mat-card-title>{{ summary.tenant.name }}</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (summary.mainBranch; as main) {
                <p>شعبه اصلی: {{ main.name }}</p>
                <p>{{ main.city }} — {{ main.address }}</p>
              } @else {
                <p>شعبه اصلی ثبت نشده است.</p>
              }
            </mat-card-content>
          </mat-card>
        </div>
        <div class="col-md-4">
          <app-count-widget Title="تعداد شعب" Icon="store" [Value]="summary.branchesCount" />
        </div>
      </div>
      @if (workspace.allows('TENANT.SUBSCRIPTION.READ', 'PAGE', '/dashboard/subscription')) {
        <mat-card class="mb-25 border-radius">
          <mat-card-content>
            <a mat-flat-button routerLink="/dashboard/subscription">مدیریت اشتراک و سفارش‌ها</a>
          </mat-card-content>
        </mat-card>
      }
    } @else {
      <p role="status">اطلاعات فضای کاری در دسترس نیست.</p>
    }
  `,
})
export class WorkspaceOverviewComponent {
  readonly workspace = inject(TenantWorkspaceService);
}
