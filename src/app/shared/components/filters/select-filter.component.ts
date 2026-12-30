import { MatButtonModule } from '@angular/material/button';
import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { GridComponent } from '../grid/grid.component';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';

@Component({
  selector: 'app-select-filter',
  standalone: true,
  imports: [MatButtonModule,
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatSelectModule,
    NgxMatSelectSearchModule
  ],
  template: `
    <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
      <mat-label>{{ label }}</mat-label>

      <mat-select
        [value]="draft" [compareWith]="sameValue"
        (selectionChange)="draft = $event.value"
        (openedChange)="onPanelToggle($event)">

        @if (searchable) {
          <mat-option>
            <ngx-mat-select-search
              [formControl]="searchCtrl"
              [placeholderLabel]="searchPlaceholder"
              [noEntriesFoundLabel]="noResultText">
            </ngx-mat-select-search>
          </mat-option>
        }

        @if (showNeutralOption) {
          <mat-option [value]="neutralOptionValue">
            {{ neutralOptionLabel }}
          </mat-option>
        }

        @for (option of options; track option[idField]) {
          <mat-option [value]="option[idField]">
            {{ option[valueField] }}
          </mat-option>
        }
      </mat-select>
      @if (draft != null && draft !== '' && !sameValue(draft, neutralOptionValue)) {
        <button type="button" mat-icon-button matSuffix [attr.aria-label]="'پاک کردن فیلتر ' + (label || field)"
                (click)="$event.stopPropagation(); draft = neutralOptionValue">
          <i class="material-symbols-outlined" aria-hidden="true">close</i>
        </button>
      }
    </mat-form-field>
    <div class="action-toolbar grid-filter-actions">
      <button type="button" mat-flat-button (click)="apply()">اعمال</button>
      <button type="button" mat-stroked-button (click)="grid.closeFilter()">لغو</button>
    </div>
  `,
})
export class SelectFilterComponent implements OnInit {
    @Input() grid!:GridComponent
    @Input() field!:string
  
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

  readonly searchCtrl = new FormControl('');

  private readonly destroyRef = inject(DestroyRef);

  draft: any;
  readonly sameValue = (a: unknown, b: unknown) =>
    a === b || (a != null && b != null && String(a) === String(b));

  ngOnInit(): void {
    const saved = this.grid.filterValue(this.field);
    this.draft = saved === undefined ? this.selectedValue :
      (this.options?.find(item => this.sameValue(item[this.idField], saved))?.[this.idField] ?? saved);
    if (this.searchable) {
      this.searchCtrl.valueChanges
        .pipe(
          debounceTime(this.searchDebounceMs),
          distinctUntilChanged(),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(term => {
          this.searchChanged.emit(term ?? '');
        });
    }
  }

  apply(): void {
    const value = this.draft;
    this.grid.closeFilter();
    this.grid.setColumnFilter(this.field, this.sameValue(value, this.neutralOptionValue) ? null : value, 'Equals');
    this.selectionChanged.emit(value);
  }

  onPanelToggle(opened: boolean): void {
    if (!opened && this.clearSearchOnClose && this.searchCtrl.value) {
      this.searchCtrl.setValue('', { emitEvent: false });
      this.searchChanged.emit('');
    }
  }
}
