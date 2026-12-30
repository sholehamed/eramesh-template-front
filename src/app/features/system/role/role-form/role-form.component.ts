import { Component, inject, OnInit, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { BaseFormComponent, CustomInputComponent, CustomTextEreaComponent, CustomToggleComponent } from '../../../../shared/components/form-components';
import { FormRequest } from '../../../../shared/components/form-request';
import { PageHeaderComponent } from '../../../../shared/components/grid-components';
import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { RolesService } from '../roles.service';

@Component({
  selector: 'app-role-form',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent,
    CustomTextEreaComponent, CustomToggleComponent, LoadingButtonComponent, PageHeaderComponent, SkeletonComponent],
  templateUrl: './role-form.component.html',
  styleUrl: './role-form.component.scss',
})
export class RoleFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/system/roles'];
  private readonly roles = inject(RolesService);
  readonly roleId = this.route.snapshot.paramMap.get('userId');
  readonly request = new FormRequest();
  readonly protectedRole = signal(false);
  readonly nameErrors = [
    { type: 'required', message: 'نام نقش را وارد کنید.' },
    { type: 'reserved', message: 'این نام برای مدیر اصلی سیستم رزرو شده است.' },
  ];
  override form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [
      Validators.required,
      (control: AbstractControl) => {
        const name = String(control.value ?? '').trim();
        if (!name) return { required: true };
        return name.toUpperCase() === 'SUPERADMIN' ? { reserved: true } : null;
      },
    ] }),
    description: new FormControl<string | null>(null),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  ngOnInit(): void {
    if (this.roleId) this.load();
  }

  load(): void {
    const id = this.roleId;
    if (!id) return;
    this.request.load(() => this.roles.getById(id), item => {
      const role = item as { name?: string; description?: string | null; isActive?: boolean } | null;
      if (!role || typeof role.name !== 'string' || typeof role.isActive !== 'boolean') {
        this.request.loadFailed.set(true);
        return;
      }
      this.protectedRole.set(role.name.trim().toUpperCase() === 'SUPERADMIN');
      this.form.reset({ name: role.name, description: role.description ?? null, isActive: role.isActive });
    });
  }

  save(): void {
    if (this.protectedRole() || this.request.saving() || this.request.loading()) return;
    const name = this.form.controls.name;
    name.setValue(name.value.trim());
    if (!this.form.valid) {
      this.form.markAllAsTouched();
      return;
    }
    this.request.save(this.form, () => this.roleId
      ? this.roles.update(this.roleId, this.form)
      : this.roles.create(this.form), () => this.back());
  }
}
