import { Component, Input, OnInit, EventEmitter, Output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { CustomSelectComponent } from '../input-select.component';
import type { GridComponent } from '../grid/grid.component';

@Component({
  selector: 'app-select-filter',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, CustomSelectComponent],
  template: `
    <div [formGroup]="form">
      <app-custom-select controlName="gridFilterChoice" [label]="label" [options]="options"
        [idField]="idField" [valueField]="valueField" [compareWith]="sameValue"
        [showNeutralOption]="showNeutralOption" [neutralOptionLabel]="neutralOptionLabel"
        [neutralOptionValue]="neutralOptionValue" [searchable]="searchable"
        [searchPlaceholder]="searchPlaceholder" [noResultText]="noResultText"
        [searchDebounceMs]="searchDebounceMs" [clearSearchOnClose]="clearSearchOnClose"
        (searchChanged)="searchChanged.emit($event)" />
      <div class="action-toolbar grid-filter-actions">
        <button type="button" mat-flat-button (click)="apply()">اعمال</button>
        <button type="button" mat-stroked-button (click)="grid.closeFilter()">لغو</button>
        <button type="button" mat-button (click)="draft.setValue(neutralOptionValue)">پاک کردن</button>
      </div>
    </div>
  `,
})
export class SelectFilterComponent implements OnInit {
  @Input() grid!: GridComponent;
  @Input() field!: string;
  @Input() label: string = '';
  @Input({ required: true }) options: any[] = [];
  @Input() idField: string = 'id';
  @Input() valueField: string = 'name';

  @Input() selectedValue: any = null;

  @Input() showNeutralOption: boolean = false;
  @Input() neutralOptionLabel: string = 'همه';
  @Input() neutralOptionValue: any = null;

  // search config
  @Input() searchable: boolean = false;
  @Input() searchPlaceholder: string = 'جستجو...';
  @Input() noResultText: string = 'موردی یافت نشد';
  @Input() searchDebounceMs: number = 400;
  @Input() clearSearchOnClose: boolean = true;

  @Output() selectionChanged = new EventEmitter<any>();
  @Output() searchChanged = new EventEmitter<string>();

  readonly draft = new FormControl<any>(null);
  readonly form = new FormGroup({ gridFilterChoice: this.draft });
  readonly sameValue = (a: unknown, b: unknown) =>
    a === b || (a != null && b != null && String(a) === String(b));

  ngOnInit(): void {
    const saved = this.grid.filterValue(this.field);
    this.draft.setValue(saved === undefined ? this.selectedValue : saved);
  }

  apply(): void {
    const raw = this.draft.value;
    const value = this.options?.find(item => this.sameValue(item[this.idField], raw))?.[this.idField] ?? raw;
    this.grid.closeFilter();
    this.grid.setColumnFilter(this.field, this.sameValue(value, this.neutralOptionValue) ? null : value, 'Equals');
    this.selectionChanged.emit(value);
  }
}
