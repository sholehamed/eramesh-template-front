import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

@Component({
  selector: 'app-workspace-business',
  imports: [PageHeaderComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    <mat-card class="mb-25 border-radius">
      <mat-card-content>
        @if (workspace.summary()?.profile; as profile) {
          <dl>
            <dt>نام کسب‌وکار</dt><dd>{{ profile.displayName }}</dd>
            <dt>نوع فعالیت</dt><dd>{{ profile.activityType }}</dd>
            <dt>شهر</dt><dd>{{ profile.city }}</dd>
            <dt>نشانی</dt><dd>{{ profile.address }}</dd>
          </dl>
          @if (workspace.allows('TENANT.BUSINESS.UPDATE', 'ACTION', '/dashboard/business')) {
            <button mat-flat-button routerLink="/dashboard/business/edit">ویرایش اطلاعات کسب‌وکار</button>
          }
        } @else {
          <p role="status">اطلاعات کسب‌وکار ثبت نشده یا در دسترس نیست.</p>
        }
        @if (workspace.allows('TENANT.WEBSITE.MANAGE', 'ACTION', '/dashboard/business')) {
          <a mat-stroked-button routerLink="/dashboard/business/website">مدیریت وب‌سایت عمومی</a>
        }
      </mat-card-content>
    </mat-card>
  `,
})
export class WorkspaceBusinessComponent {
  readonly workspace = inject(TenantWorkspaceService);
}
