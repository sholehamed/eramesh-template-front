import { MatButtonModule } from '@angular/material/button';
import { Component, Input, OnInit } from '@angular/core';
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from '@angular/material/input';
import { GridComponent } from '../grid/grid.component';

@Component({
  selector: 'app-text-filter',
  imports: [MatButtonModule, MatFormFieldModule,MatInputModule],
  template: ` <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
      <mat-label>{{label}}</mat-label>
      <input #filterInput matInput [value]="draft" (input)="draft = filterInput.value" (keydown.enter)="apply()" [placeholder]="placeHolder!">
      @if (draft) {
        <button type="button" mat-icon-button matSuffix [attr.aria-label]="'پاک کردن فیلتر ' + (label || field)"
                (click)="$event.stopPropagation(); draft = ''; filterInput.focus()">
          <i class="material-symbols-outlined" aria-hidden="true">close</i>
        </button>
      }
    </mat-form-field>
    <div class="action-toolbar grid-filter-actions">
      <button type="button" mat-flat-button (click)="apply()">اعمال</button>
      <button type="button" mat-stroked-button (click)="grid.closeFilter()">لغو</button>
    </div>`,
})
export class TextFilterComponent implements OnInit {
  draft = '';

  ngOnInit(): void { this.draft = this.grid.filterValue(this.field) ?? ''; }

  apply(): void {
    this.grid.closeFilter();
    this.grid.setColumnFilter(this.field, this.draft, 'Contains');
  }

  @Input() grid!:GridComponent
  @Input() label!:string
  @Input() field!:string
  @Input() placeHolder?:string=''
}
