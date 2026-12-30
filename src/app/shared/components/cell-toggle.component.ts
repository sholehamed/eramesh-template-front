import { Component, Input, Output, EventEmitter } from '@angular/core';

@Component({
  selector: 'app-cell-toggle',
  standalone: true,
  template: `
    <label class="ui-switch" [class.warn]="color === 'warn'" [class.label-first]="labelPosition === 'before'">
      <input #toggle type="checkbox" role="switch" [attr.id]="id || null"
             [checked]="value" [disabled]="disabled"
             [attr.aria-label]="(toggle.checked ? trueLabel : falseLabel) || 'تغییر وضعیت'"
             (change)="onToggleChange(toggle.checked)" />
      <span class="track" aria-hidden="true"></span>
      <span class="caption">{{ toggle.checked ? trueLabel : falseLabel }}</span>
    </label>
  `,
  styleUrl: './switch.component.css',
})
export class CellToggleComponent {
  @Input() value:boolean=false
  @Input() disabled = false;
  @Input() trueLabel: string = '';
  @Input() falseLabel: string = '';
  @Input() id: string = '';
  @Input() color: 'primary' | 'accent' | 'warn' = 'primary';
  @Input() labelPosition: 'before' | 'after' = 'after';

  @Output() toggleChanged = new EventEmitter<boolean>();




  onToggleChange(checked: boolean): void {
    if (!this.disabled) this.toggleChanged.emit(checked);
  }

  
}
