import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { SelfNameComponent } from './self-name.component';
import { avatarPictureId } from '../../shared/services/token-storage.service';
import { SidebarMenuService } from '../../shared/layouts/dashboard-layout/common/sidebar/sidebar-menu.service';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { AvatarUploadComponent } from '../../shared/components/avatar-upload/avatar-upload.component';
import { PageHeaderComponent } from '../../shared/components/grid-components';
import { AuthService, UserInfo } from '../../shared/services/auth.service';

@Component({
  standalone: true,
  imports: [SkeletonComponent, SelfNameComponent, AvatarUploadComponent, PageHeaderComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    <mat-card dir="rtl" class="p-4">
      @if (user(); as account) {
        <div class="d-flex align-items-center gap-3 flex-wrap">
          <app-avatar-upload [value]="pictureId(account.picture)" [editable]="false" [refresh]="false" [size]="72" />
          <div class="identity">
            <h2 class="mb-1"><bdi>{{ account.given_name || account.username }}</bdi></h2>
            <span>نام کاربری · <bdi>{{ account.username }}</bdi></span>
          </div>
        </div>
        <app-self-name (displayName)="applyName($event)" />
        <section class="roles">
          <h3>نقش‌های مستقیم من</h3>
          @if (rolesFailed()) {
            <p role="status">دریافت نقش‌ها ممکن نشد.</p>
            <button mat-button type="button" (click)="loadRoles()">تلاش مجدد</button>
          } @else if (roles(); as titles) {
            <div class="d-flex flex-wrap gap-2">
              @for (title of titles; track $index) {
                <bdi>{{ title }}</bdi>
              } @empty { <span>نقش مستقیمی ثبت نشده است.</span> }
            </div>
          } @else { <span role="status">در حال دریافت نقش‌ها…</span><app-skeleton kind="line" /> }
        </section>
      } @else if (failed()) {
        <p role="alert">دریافت اطلاعات حساب مدیریت سیستم امکان‌پذیر نشد.</p>
        <div><button mat-button type="button" (click)="load()">تلاش مجدد</button></div>
      } @else {
        <p role="status">در حال دریافت اطلاعات حساب…</p>
        <app-skeleton kind="metric" />
        <div class="roles"><app-skeleton kind="rows" /></div>
      }
      <div class="mt-3"><a mat-button routerLink="/system/dashboard">بازگشت به داشبورد</a></div>
    </mat-card>
  `,
  styles: [`
    mat-card { max-width: 44rem; border: 1px solid var(--borderColor); }
    .identity { min-width: 0; overflow-wrap: anywhere; }
    .roles { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--borderColor); }
    .roles h3 { font-size: 15px; margin-bottom: 12px; }
    .roles bdi { padding: 5px 12px; border-radius: 12px; overflow-wrap: anywhere;
      background: color-mix(in srgb, var(--primaryColor) 10%, transparent); }
  `]
})
export class SystemProfileComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly user = signal<UserInfo | null>(null);
  readonly failed = signal(false);

  private readonly menu = inject(SidebarMenuService);
  readonly roles = signal<string[] | null>(null);
  readonly rolesFailed = signal(false);

  readonly pictureId = avatarPictureId;

  applyName(name: string): void {
    const current = this.user();
    if (!current || current.sub !== this.auth.getUserInfo().sub) return;
    this.user.set({ ...current, given_name: name });
    this.auth.saveUserInfo({ ...current, given_name: name });
  }

  loadRoles(): void {
    if (!this.user()) return;
    this.rolesFailed.set(false);
    this.roles.set(null);
    this.menu.getRoles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: values => this.roles.set(values.map(role => role.title)),
      error: () => this.rolesFailed.set(true),
    });
  }

  constructor() { this.load(); }

  load(): void {
    this.failed.set(false);
    this.user.set(null);
    this.auth.readCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => {
        if (account?.account_type === 'system' && account.sub && account.username) {
          this.user.set(account);
          this.loadRoles();
        } else {
          this.failed.set(true);
        }
      },
      error: () => this.failed.set(true),
    });
  }
}
