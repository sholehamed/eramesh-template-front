import { FormRequest } from '../../../../shared/components/form-request';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { Component, inject, Input, OnInit } from '@angular/core';
import { FormGroup, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { BaseFormComponent } from '../../../../shared/components/base-form.component';
import { UsersService } from '../users.service';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AvatarUploadComponent } from '../../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../../shared/components/grid-components';
import { CustomInputComponent, RemoteValidatorFn } from '../../../../shared/components/input-string.component';
import { CustomToggleComponent } from '../../../../shared/components/input-toggle.component';
import { NoAutofillDirective } from '../../../../shared/directives/noAutoFill';
import { map } from 'rxjs';
import { CustomizerSettingsService } from '../../../../shared/services/customizer-settings.service';

@Component({
  selector: 'app-user-form.component',
    imports: [SkeletonComponent, LoadingButtonComponent, NoAutofillDirective, ReactiveFormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule, AvatarUploadComponent, CustomInputComponent, CustomToggleComponent, PageHeaderComponent],
  templateUrl: './user-form.component.html',
  styleUrl: './user-form.component.scss',
})
export class UserFormComponent extends BaseFormComponent implements OnInit {
  override backUrl?: any[]=['/system/users'];
  @Input() userId?:string
themeService:CustomizerSettingsService=inject(CustomizerSettingsService)
service:UsersService=inject(UsersService)
update:boolean=false;
 // ⚠️ باید arrow property باشد تا this حفظ شود
  checkUsername: RemoteValidatorFn = (value: string) =>
  this.service.isUsernameTaken(value,this.userId).pipe(
    map(taken => (taken ? { usernameTaken: true } : null))
  );

  readonly request = new FormRequest();

  ngOnInit(): void {
    if (this.userId) {
      this.update = true;
      this.load();
    }
  }

  load(): void {
    this.request.load(() => this.service.getById(this.userId), item => {
      this.form.patchValue(item);
    });
  }

  override form: FormGroup<any> = new FormGroup({
    firstName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    lastName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    userName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
     password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
     avatar: new FormControl('', {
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

  Submit(): void {
    this.request.save(this.form, () => this.update
      ? this.service.update(this.userId, this.form)
      : this.service.create(this.form), () => this.back());
  }
}
