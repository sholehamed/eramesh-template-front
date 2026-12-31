import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatDividerModule } from '@angular/material/divider';
import { MenuCategoryDto, MenuDto, MenuCreateCommand } from '../menu-management.model';
import { CustomInputComponent, CustomSelectComponent, CustomToggleComponent } from '../../../../shared/components/form-components';
import { PermissionsService } from '../../resources/permissions/permissions.service';



export type MenuDrawerMode = 'create-root' | 'create-child' | 'edit' | null;

@Component({
  selector: 'app-menu-editor-drawer',
  standalone: true,
  imports: [
    CommonModule, LoadingButtonComponent,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
    MatDividerModule,
    CustomInputComponent,
    CustomSelectComponent,
    CustomToggleComponent
],
  templateUrl: './menu-editor-drawer.component.html',
  styleUrls: ['./menu-editor-drawer.component.scss'],
})
export class MenuEditorDrawerComponent implements OnChanges,OnInit {
  ngOnInit(): void {
this.searchPermission();

  }
  private readonly fb = inject(FormBuilder);
  private _permissionService=inject(PermissionsService)
  @Input({ required: true }) mode: MenuDrawerMode = null;
  @Input() busy = false;
  @Input() saveError = '';
  readonly permissionError = signal(false);
  private lookup?: Subscription;
  private readonly destroyRef = inject(DestroyRef);
  @Input() category: MenuCategoryDto | null = null;
  @Input() menu: MenuDto | null = null;
  @Output() saved = new EventEmitter<MenuCreateCommand>();
  @Output() cancelled = new EventEmitter<void>();
  permissions=signal<any|null>([])
searchPermission(text?:string){
    this.lookup?.unsubscribe();
    this.permissionError.set(false);
    this.lookup = this._permissionService.getLookup(text).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: x => this.permissions.set(x ?? []), error: () => this.permissionError.set(true)
    })
  }
  form = this.fb.group({
    categoryId: this.fb.nonNullable.control('', [Validators.required]),
    parentId: this.fb.control<string | null>(null),
    title: this.fb.nonNullable.control('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]),
    icon: this.fb.control<string | null>(null, [Validators.maxLength(50)]),
    order: this.fb.nonNullable.control(1, [Validators.required, Validators.min(0), Validators.max(32767), Validators.pattern(/^\d+$/)]),
    route: this.fb.control<string | null>(null),
    externalUrl: this.fb.control<string | null>(null),
    permissionId: this.fb.control<string | null>(null),
    isActive: this.fb.nonNullable.control(true),
    isHidden: this.fb.nonNullable.control(false),
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['mode'] || changes['category'] || changes['menu']) {
      this.patchForm();

    }
  }

  private patchForm(): void {
    const categoryId = this.category?.id ?? '';
    const parentId =
      this.mode === 'create-child'
        ? this.menu?.id ?? null
        : this.mode === 'edit'
        ? this.menu?.parentId ?? null
        : null;

    this.form.reset({
      categoryId,
      parentId,
      title: this.mode === 'edit' ? this.menu?.title ?? '' : '',
      icon: this.mode === 'edit' ? this.menu?.icon ?? null : null,
      order: this.mode === 'edit' ? this.menu?.order ?? 1 : 1,
      route: this.mode === 'edit' ? this.menu?.route ?? null : null,
      externalUrl: this.mode === 'edit' ? this.menu?.externalUrl ?? null : null,
      permissionId: this.mode === 'edit' ? this.menu?.permissionId ?? null : null,
      isActive: this.mode === 'edit' ? this.menu?.isActive ?? true : true,
      isHidden: this.mode === 'edit' ? this.menu?.isHidden ?? false : false,
    });
  }

  get conflictingLinks(): boolean {
    const { route, externalUrl } = this.form.controls;
    return !!route.value?.trim() && !!externalUrl.value?.trim();
  }

  get titleText(): string {
    switch (this.mode) {
      case 'create-root': return 'ایجاد منوی ریشه';
      case 'create-child': return 'ایجاد زیرمنو';
      case 'edit': return 'ویرایش منو';
      default: return '';
    }
  }

  submit(): void {
    if (this.busy) return;
    if (this.form.invalid || this.conflictingLinks) {
      this.form.markAllAsTouched();
      return;
    }
    const rawValue = this.form.getRawValue();
    this.saved.emit({ ...rawValue, title: rawValue.title.trim(), route: rawValue.route?.trim() || null,
      externalUrl: rawValue.externalUrl?.trim() || null, order: Number(rawValue.order) } as MenuCreateCommand);
  }

  close(): void {
    if (!this.busy) this.cancelled.emit();
  }
}
