import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { Component, DestroyRef, inject, Input, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import{Location} from '@angular/common'
import { TenantsService } from '../tenants.service';
import
 { 
  CustomInputComponent,
   CustomToggleComponent,
   PageHeaderComponent,
   AvatarUploadComponent ,
   BaseFormComponent,
   NoAutofillDirective
  } from '../../../../shared/components/form-components';
import { CustomizerSettingsService } from '../../../../shared/services/customizer-settings.service';


@Component({
  selector: 'app-tenant-form.component',
    imports: [LoadingButtonComponent, SkeletonComponent, NoAutofillDirective, ReactiveFormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule, AvatarUploadComponent, CustomInputComponent, CustomToggleComponent, PageHeaderComponent],
  templateUrl: './tenant-form.component.html',
  styleUrl: './tenant-form.component.scss',
})
export class TenantFormComponent extends BaseFormComponent implements OnInit {
  override backUrl?: any[]=['/system/tenants'];
  @Input() tenantId?:string
themeService:CustomizerSettingsService=inject(CustomizerSettingsService)
_loc:Location=inject(Location)
service:TenantsService=inject(TenantsService)
update:boolean=false;
private readonly destroyRef = inject(DestroyRef);
readonly loading = signal(false);
readonly saving = signal(false);
readonly editAllowed = signal(false);
readonly error = signal('');

ngOnInit() {
 

  if (this.tenantId) {
    this.update=true
    this.form.disable();
    this.load();
  } else { this.editAllowed.set(true); }
}
 
load(){
  this.loading.set(true);
  this.service.getById(this.tenantId).pipe(
    takeUntilDestroyed(this.destroyRef),
    finalize(() => this.loading.set(false)),
  ).subscribe({
     next: (item:any) => {
      if (item?.isMaster !== false) { this.error.set('ویرایش مستأجر نصب مجاز نیست.'); return; }
      this.form.enable();
      this.editAllowed.set(true);
      
      this.form.patchValue({
        domain:item.domain,
        favicon:item.favicon,
        logo:item.logo,
        name: item.name,
        slug: item.slug,
        isActive: item.isActive,
      });
    },
    error: () => this.error.set('دریافت اطلاعات مستأجر ناموفق بود.'),
  })
}
  override form: FormGroup<any> = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    slug: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
     domain: new FormControl('', {
      nonNullable: true,
      validators: [],
    }),
     favicon: new FormControl('', {
      nonNullable: true,
      validators: [],
    }),
     logo: new FormControl('', {
      nonNullable: true,
      validators: [],
    }),
    isActive: new FormControl(true, {
      nonNullable: true,
      validators: [Validators.required],
    },
  ),
  },
);
 
  Submit() {
    if (this.saving() || !this.editAllowed() || this.form.disabled || this.form.invalid) return;
    this.error.set('');
    this.saving.set(true);
    const request = this.update
      ? this.service.update(this.tenantId, this.form)
      : this.service.create(this.form);
    this.form.disable({ emitEvent: false });
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving.set(false);
        this.form.enable({ emitEvent: false });
      }),
    ).subscribe({
      next: () => {
        this.form.markAsPristine();
        this.back();
      },
      error: () => this.error.set('ذخیره اطلاعات مستأجر انجام نشد.'),
    });
  }
}
