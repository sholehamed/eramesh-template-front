import { Component } from '@angular/core';
import { RouterOutlet } from "@angular/router";
import { PageHeaderComponent } from '../../../../shared/components/grid-components';

@Component({
  selector: 'app-tenant-detail.component',
    imports: [RouterOutlet, PageHeaderComponent],
  templateUrl: './tenant-detail.component.html',
  styleUrl: './tenant-detail.component.scss',
})
export class TenantDetailComponent {
}
