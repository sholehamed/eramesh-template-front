import { MatButtonModule } from '@angular/material/button';
import { Component, Input } from '@angular/core';
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from '@angular/material/input';
import { GridComponent } from '../grid/grid.component';

@Component({
  selector: 'app-text-filter',
  imports: [MatButtonModule, MatFormFieldModule,MatInputModule],
  template: ` <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
      <mat-label>{{label}}</mat-label>
      <input #filterInput matInput (input)="grid.setColumnFilter(field,filterInput.value,'Contains')" [placeholder]="placeHolder!">
      @if (filterInput.value) {
        <button type="button" mat-icon-button matSuffix [attr.aria-label]="'پاک کردن فیلتر ' + (label || field)"
                (click)="$event.stopPropagation(); filterInput.value = ''; grid.setColumnFilter(field, '', 'Contains'); filterInput.focus()">
          <i class="material-symbols-outlined" aria-hidden="true">close</i>
        </button>
      }
    </mat-form-field>`,
})
export class TextFilterComponent {
  @Input() grid!:GridComponent
  @Input() label!:string
  @Input() field!:string
  @Input() placeHolder?:string=''
}
