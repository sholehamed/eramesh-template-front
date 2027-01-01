import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { WebsiteHeroComponent } from '../../../shared/components/website-hero/website-hero.component';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';
import { validWebsiteContent } from '../../public/public-website.service';

@Component({
  selector: 'app-workspace-website',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule, LoadingButtonComponent, WebsiteHeroComponent],
  template: `
    <app-page-header />
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (editor(); as site) {
      <mat-card class="mb-25 border-radius"><mat-card-content>
        <h2>محتوای عمومی وب‌سایت</h2>
        <p>{{ site.published ? 'وب‌سایت منتشر شده است.' : 'وب‌سایت هنوز منتشر نشده است.' }} تغییرات پیش‌نویس تا زمان انتشار عمومی نمی‌شوند.</p>
        <form [formGroup]="form" (ngSubmit)="change('save')">
          <app-custom-input controlName="title" label="عنوان عمومی" [validationErrors]="errors" />
          <app-custom-input controlName="description" label="متن معرفی" [validationErrors]="errors" />
          <div class="form-actions">
            <app-loading-button type="submit" label="ذخیره پیش‌نویس" [loading]="busy()"
              [disabled]="blocked() || form.invalid || !form.dirty" />
            <button type="button" mat-flat-button (click)="change('publish')"
              [disabled]="busy() || blocked() || form.dirty || !site.draft">انتشار پیش‌نویس</button>
            <button type="button" mat-stroked-button (click)="change('unpublish')"
              [disabled]="busy() || blocked() || form.dirty || !site.published">لغو انتشار</button>
            <button type="button" mat-button (click)="back()" [disabled]="busy()">بازگشت</button>
          </div>
        </form>
      </mat-card-content></mat-card>
      @if (form.controls.title.value.trim()) {
        <h2>پیش‌نمایش پیش‌نویس</h2>
        <app-website-hero [title]="form.controls.title.value" [description]="form.controls.description.value" />
      }
    } @else if (busy()) { <p role="status">در حال دریافت اطلاعات…</p> }
    @else { <button mat-button (click)="back()">بازگشت</button> }
  `,
})
export class WorkspaceWebsiteComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/business'];
  private readonly service = inject(WorkspaceWebsiteService);
  private readonly destroyRef = inject(DestroyRef);
  readonly editor = signal<WebsiteEditor | null>(null);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly errors = [{ type: 'required', message: 'عنوان الزامی است.' }, { type: 'maxlength', message: 'طول متن بیش از حد مجاز است.' }];
  override form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(400)] }),
  });
  constructor() { super(inject(MatDialog)); }
  private apply(site: WebsiteEditor) {
    this.editor.set(site);
    this.form.reset(site.draft ?? { title: '', description: '' });
  }
  ngOnInit() {
    this.busy.set(true);
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: site => this.apply(site), error: () => this.error.set('دسترسی به مدیریت وب‌سایت تأیید نشد.'),
    });
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  change(action: 'save' | 'publish' | 'unpublish') {
    const site = this.editor();
    const raw = this.form.getRawValue();
    const content = action === 'save' ? { title: raw.title.trim(), description: raw.description.trim() } : null;
    if (!site || this.busy() || this.blocked() ||
      (action === 'save' ? !this.form.dirty || !validWebsiteContent(content) : this.form.dirty) ||
      (action === 'publish' && !site.draft) || (action === 'unpublish' && !site.published)) return;
    this.busy.set(true); this.isSaving = true; this.error.set(''); this.message.set('');
    this.form.disable({ emitEvent: false });
    this.service.change(site, action, content).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false); this.isSaving = false;
      if (!this.blocked()) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: value => {
        this.apply(value);
        this.message.set(action === 'save' ? 'پیش‌نویس ذخیره شد.' : action === 'publish' ? 'وب‌سایت منتشر شد.' : 'انتشار لغو شد.');
      },
      error: () => {
        this.blocked.set(true);
        this.error.set('نتیجه تغییر تأیید نشد؛ قبل از تلاش دوباره صفحه را باز کنید.');
      },
    });
  }
}
