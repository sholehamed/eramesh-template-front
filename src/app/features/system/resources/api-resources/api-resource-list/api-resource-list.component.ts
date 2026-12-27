import { createSystemUiAccessState } from '../../../../../shared/services/system-ui-access.service';
import { finalize } from 'rxjs';
import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, inject, Input, signal, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';

import { ApiResourcesService } from '../api-resources.service';
import {
  PageHeaderComponent,
GridCellTemplateDirective,
GridHeaderFilterTemplateDirective,
GridComponent,
TextFilterComponent,
SelectFilterComponent,
CellToggleComponent,
GridQuery,
GridColumn,
PagedList
}from '../../../../../shared/components/grid-components'
import { ResourcesService } from '../../resources.service';
import { CustomizerSettingsService } from '../../../../../shared/services/customizer-settings.service';
@Component({
  selector: 'app-api-resource-list',
    imports: [GridHeaderFilterTemplateDirective, GridCellTemplateDirective, MatButtonModule, CommonModule, MatCardModule, MatButtonModule, MatMenuModule, MatTableModule, MatCheckboxModule, MatPaginatorModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, GridComponent, RouterLink, MatExpansionModule, TextFilterComponent, CellToggleComponent, MatIconModule, SelectFilterComponent, PageHeaderComponent],
  templateUrl: './api-resource-list.component.html',
  styleUrl: './api-resource-list.component.scss',
})
export class ApiResourceListComponent implements AfterViewInit, OnInit {
  @Input() access?: string;
  readonly uiAccess = createSystemUiAccessState();
  ngOnInit(): void { this.uiAccess.load(); }
  canEditPage(kind: 'create' | 'edit'): boolean {
    return this.resourceId ? this.uiAccess.allows('system.resources', 'system.api-resources.resource-list', 'system.api-resources.resource-' + kind) : this.uiAccess.allows('system.api-resources.' + kind);
  }
  canChangeState(): boolean {
    return this.uiAccess.allows('system.api-resources.action.change-state');
  }
@Input() resourceId?:string;
  themeService: CustomizerSettingsService = inject(CustomizerSettingsService);
  resourceService:ResourcesService=inject(ResourcesService)

  service: ApiResourcesService = inject(ApiResourcesService);

list = signal<PagedList | null>(null);

  columns: GridColumn[] = [
    {
      key: 'key',
      label: 'کد ',
      type: 'text',
      sortable: true
    },
   
     {
      key: 'title',
      label: 'عنوان ',
      type: 'text',
      sortable: true
    },
     {
      key: 'resource',
      label: 'منبع ',
      type: 'text',
      sortable: true
    },
     {
      key: 'httpMethod',
      label: 'HttpMethod',
      type: 'text',
      sortable: true
    },
    {
      key: 'routeTemplate',
      label: 'قالب مسیر',
      type: 'text',
      sortable: true
    },
     {
      key: 'allowAnonymous',
      label: 'دسترسی ناشناس',
      sortable: true
    },
    {
      key: 'isDeprecated',
      label: 'منقضی شده',
      sortable: true
    },
     {
      key: 'isActive',
      label: 'فعال/غیرفعال',
      sortable: true
    },
  ];
   modules=signal<any|null>([])
  ngAfterViewInit(): void {
    this.searchModule()
  }
  searchModule(text?:string){
this.resourceService.getLookup().subscribe({
      next:x=>{this.modules.set(x)}
    })
  }
changeState(id:string){
    if (!this.canChangeState()) return;
this.service.changeState(id).subscribe({
  next:v=>{
    
  }
})
}
syncing = false;
syncError = '';
canSync(): boolean {
  return !!this.resourceId && this.uiAccess.allows('system.resources', 'system.api-resources.resource-list', 'system.api-resources.action.sync');
}
sync() {
  if (!this.canSync() || this.syncing || !this.resourceId) return;
  this.syncing = true;
  this.syncError = '';
  this.service.sync(this.resourceId).pipe(finalize(() => this.syncing = false)).subscribe({
    next: () => this.reload(),
    error: () => this.syncError = 'همگام‌سازی تأیید نشد. فهرست را دوباره بررسی کنید.',
  });
}
reload(){
  const query:GridQuery={filters:[],pageNumber:1,pageSize:10}
  this.loadList(query)
}
  loadList(query: GridQuery): void {

    (this.resourceId ? this.service.ChildpagedList(this.resourceId, query) : this.service.pagedList(query)).subscribe({
      next: (res) => {

       this.list.set({
  pageNumber: res.pageNumber,
  totalPages: res.totalPages,
  totalCount: res.totalCount,
  data: res.data ?? []
});
      },
      error: (err) => {
        
        console.error(err);
      }
    });
  }
}



