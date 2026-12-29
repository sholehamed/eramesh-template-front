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
  imports: [AvatarUploadComponent, PageHeaderComponent, MatCardModule, MatButtonModule, RouterLink],
  template: `
    <app-page-header />
    <mat-card dir="rtl" class="p-4">
      @if (user(); as account) {
        <div class="d-flex align-items-center gap-3 flex-wrap">
          <app-avatar-upload [value]="account.picture ?? null" [editable]="false" [refresh]="false" [size]="72" />
          <div class="identity">
            <h2 class="mb-1"><bdi>{{ account.given_name || account.username }}</bdi></h2>
            <span>نام کاربری · <bdi>{{ account.username }}</bdi></span>
          </div>
        </div>
      } @else if (failed()) {
        <p role="alert">دریافت اطلاعات حساب مدیریت سیستم امکان‌پذیر نشد.</p>
        <div><button mat-button type="button" (click)="load()">تلاش مجدد</button></div>
      } @else {
        <p role="status">در حال دریافت اطلاعات حساب…</p>
      }
      <div class="mt-3"><a mat-button routerLink="/system/dashboard">بازگشت به داشبورد</a></div>
    </mat-card>
  `,
  styles: ['mat-card { max-width: 44rem; } .identity { min-width: 0; overflow-wrap: anywhere; }']
})
export class SystemProfileComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly user = signal<UserInfo | null>(null);
  readonly failed = signal(false);

  constructor() { this.load(); }

  load(): void {
    this.failed.set(false);
    this.user.set(null);
    this.auth.readCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => {
        if (account?.account_type === 'system' && account.sub && account.username) {
          this.user.set(account);
        } else {
          this.failed.set(true);
        }
      },
      error: () => this.failed.set(true),
    });
  }
}
