import { ProductConfigurationService } from '../../../../services/product-configuration.service';
import { CommonModule, NgClass } from '@angular/common';
import { Component, inject, OnInit, signal, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { ToggleService } from '../header/toggle.service';
import { MenuCategoryDto, SidebarMenuService, SidebarRole } from './sidebar-menu.service';
import { TenantContextService } from '../../../../services/tenant-context.service';
import { CustomizerSettingsService } from '../../../../services/customizer-settings.service';
import { FileService } from '../../../../components/avatar-upload/upload.service';
import { TenantWorkspaceService } from '../../../../services/tenant-workspace.service';
import { SidebarMenuItemComponent } from './sidebar-menu-item.component/sidebar-menu-item.component';
import { NgScrollbarModule } from 'ngx-scrollbar';


@Component({
    selector: 'app-sidebar',
    imports: [
        CommonModule,
        NgClass,
        RouterLink,
        RouterLinkActive,
        MatExpansionModule,
        MatButtonModule,
        NgScrollbarModule,
        SidebarMenuItemComponent
    ],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.scss',
    standalone: true
})
export class SidebarComponent implements OnInit {
    @Input() scope: 'system' | 'tenant' = 'system';
    readonly workspace = inject(TenantWorkspaceService);
    protected readonly _tenantContext=inject(TenantContextService)
    private readonly _fileService=inject(FileService)
    private readonly toggleService = inject(ToggleService);
    readonly themeService = inject(CustomizerSettingsService);
    private readonly menuService = inject(SidebarMenuService);

    readonly isSidebarToggled = this.toggleService.isSidebarToggled;
    readonly isToggled = this.themeService.isNavbarToggled;
    readonly panelOpenState = signal(false);

    // تبدیل به signal
    readonly roles = signal<SidebarRole[]>([]);
    readonly selectedRole = signal<SidebarRole | null>(null);
    readonly menuSections = signal<MenuCategoryDto[]>([]);
    readonly isMenuLoading = signal(false);
    readonly product = inject(ProductConfigurationService);
    _logoSrc: string | null = null;
    get logoSrc(): string | null {
        return (this.scope === 'tenant' ? this.product.tenantLogo() : null) ?? this.product.logoFor(
            this.themeService.isDarkTheme() || this.themeService.isSidebarDarkTheme());
    }
    ngOnInit(): void {
        if (this.scope === 'system') {
            this.loadMenu();
            this.loadRoles();
        }
        // this._fileService.preview(this._tenantContext.current!.logo!).subscribe(d=>{
        //    this.setPreview(d)
            
        // })
    }
 private setPreview(blob: Blob): void {
    const objectUrl = URL.createObjectURL(blob);
    this._logoSrc = objectUrl;
  }
    readonly menuFailed = signal(false);

    loadMenu(): void {
        if (this.scope !== 'system' || this.isMenuLoading()) return;
        this.menuFailed.set(false);
        this.isMenuLoading.set(true);

        this.menuService.getMyNavigation().subscribe({
            next: menuSections => {
                this.menuSections.set(menuSections);
                this.isMenuLoading.set(false);
            },
            error: () => {
                this.menuFailed.set(true);
                this.menuSections.set([]);
                this.isMenuLoading.set(false);
            }
        });
    }

    private loadRoles(): void {
        
        this.menuService.getRoles().subscribe({
            next: roles => {
                this.roles.set(roles);

                this.selectedRole.set(roles.length === 1 ? roles[0] : null);
            },
            error: error => {
                console.error('Failed to load sidebar roles', error);
            }
        });
    }

    toggle(): void {
        this.toggleService.toggle();
    }
}
