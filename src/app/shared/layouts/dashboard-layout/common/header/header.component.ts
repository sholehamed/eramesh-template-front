import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TenantWorkspaceService } from '../../../../services/tenant-workspace.service';
import { filter } from 'rxjs/operators';
import { ToggleService } from './toggle.service';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { NgClass, isPlatformBrowser } from '@angular/common';
import { RouterLink, NavigationEnd, Router } from '@angular/router';
import { Component, HostListener, inject, PLATFORM_ID, AfterViewInit, Input, signal, DestroyRef } from '@angular/core';
import { AuthService } from '../../../../services/auth.service';
import { CustomizerSettingsService } from '../../../../services/customizer-settings.service';
import { TenantBranchContextComponent } from './tenant-branch-context.component';
import { AvatarUploadComponent } from '../../../../components/avatar-upload/avatar-upload.component';



@Component({
    selector: 'app-header',
    imports: [RouterLink, MatButtonModule, MatMenuModule, NgClass, AvatarUploadComponent, TenantBranchContextComponent],
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss',
        standalone: true

})
export class HeaderComponent implements AfterViewInit {
    @Input() selectedRoleTitle?: string | null;
    @Input() scope: 'system' | 'tenant' = 'system';
    readonly workspace = inject(TenantWorkspaceService);
    private readonly destroyRef = inject(DestroyRef);
    readonly logoutPending = signal(false);
    readonly logoutError = signal('');

    async logoutSystem(): Promise<void> {
        if (this.scope !== 'system' || this.logoutPending()) return;
        this.logoutPending.set(true);
        this.logoutError.set('');
        try {
            // Let unsaved-change guards finish before clearing the current account.
            if (await this.router.navigateByUrl('/system/auth/login', { replaceUrl: true })) {
                this.auth.logout();
            }
        } catch {
            this.logoutError.set('خروج تأیید نشد. دوباره تلاش کنید.');
        } finally {
            this.logoutPending.set(false);
        }
    }

    logoutWorkspace(): void {
        if (this.scope !== 'tenant' || this.logoutPending()) return;
        this.logoutPending.set(true);
        this.logoutError.set('');
        this.workspace.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => { this.logoutPending.set(false); void this.router.navigate(['/auth/login'], { replaceUrl: true, queryParams: { workspaceStatus: 'signed-out' } }); },
            error: (error: unknown) => {
                this.logoutPending.set(false);
                if (error instanceof HttpErrorResponse && error.status === 401) {
                    this.workspace.clear();
                    void this.router.navigate(['/auth/login'], { replaceUrl: true, queryParams: { workspaceStatus: 'signed-out' } });
                } else this.logoutError.set('خروج تأیید نشد. دوباره تلاش کنید.');
            },
        });
    }

    private toggleService = inject(ToggleService);
    public themeService = inject(CustomizerSettingsService);
    private platformId = inject(PLATFORM_ID);
    private router = inject(Router);
    protected auth = inject(AuthService);

    isSidebarToggled = this.toggleService.isSidebarToggled;
    isToggled = this.themeService.isNavbarToggled;

    constructor() {
        this.router.events.pipe(
            filter(event => event instanceof NavigationEnd),
            takeUntilDestroyed(this.destroyRef)
        ).subscribe(() => {
            if (this.isSidebarToggled()) {
                this.toggleService.toggle();
            }
        });
    }

    toggle() { this.toggleService.toggle(); }
    settingsButtonToggle() { this.themeService.toggle(); }
    toggleTheme() { this.themeService.toggleTheme(); }

    isSticky = false;
    @HostListener('window:scroll')
    checkScroll() {
        const scrollPosition = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        this.isSticky = scrollPosition >= 50;
    }

    isFullscreen = false;
    ngAfterViewInit() {
        if (isPlatformBrowser(this.platformId)) {
            ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange']
                .forEach(e => document.addEventListener(e, this.onFullscreenChange.bind(this)));
        }
    }
    toggleFullscreen() {
        this.isFullscreen ? this.closeFullscreen() : this.openFullscreen();
    }
    openFullscreen() {
        if (!isPlatformBrowser(this.platformId)) return;
        const el = document.documentElement as any;
        (el.requestFullscreen ?? el.mozRequestFullScreen ?? el.webkitRequestFullscreen ?? el.msRequestFullscreen)?.call(el);
    }
    closeFullscreen() {
        if (!isPlatformBrowser(this.platformId)) return;
        const doc = document as any;
        (doc.exitFullscreen ?? doc.mozCancelFullScreen ?? doc.webkitExitFullscreen ?? doc.msExitFullscreen)?.call(doc);
    }
    onFullscreenChange() {
        if (isPlatformBrowser(this.platformId)) {
            const doc = document as any;
            this.isFullscreen = !!(doc.fullscreenElement ?? doc.webkitFullscreenElement ?? doc.mozFullScreenElement ?? doc.msFullscreenElement);
        }
    }
}
