import { Component, Input, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { CustomInputComponent } from '../input-string.component';
import type { GridComponent } from '../grid/grid.component';

@Component({
  selector: 'app-text-filter',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, CustomInputComponent],
  template: `
    <form [formGroup]="form" (ngSubmit)="apply()">
      <app-custom-input controlName="gridFilterText" [label]="label"
        [placeholder]="placeHolder || ''" [type]="type" autocomplete="off" />
      <div class="action-toolbar grid-filter-actions">
        <button type="submit" mat-flat-button>اعمال</button>
        <button type="button" mat-stroked-button (click)="grid.closeFilter()">لغو</button>
        <button type="button" mat-button (click)="draft.setValue('')">پاک کردن</button>
      </div>
    </form>
  `,
})
export class TextFilterComponent implements OnInit {
  @Input() grid!: GridComponent;
  @Input() field!: string;
  @Input() label = '';
  @Input() placeHolder?: string = '';
  @Input() type: 'text' | 'number' = 'text';

  readonly draft = new FormControl('', { nonNullable: true });
  readonly form = new FormGroup({ gridFilterText: this.draft });

  ngOnInit(): void {
    this.draft.setValue(this.grid.filterValue(this.field) ?? '');
  }

  apply(): void {
    this.grid.closeFilter();
    this.grid.setColumnFilter(this.field, this.draft.value, this.type === 'number' ? 'Equals' : 'Contains');
  }
}
