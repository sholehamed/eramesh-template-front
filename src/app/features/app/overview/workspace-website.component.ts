import { AvatarUploadComponent } from '../../../shared/components/avatar-upload/avatar-upload.component';
import { ProductConfigurationService, TenantBrandState, TenantBrandSlot } from '../../../shared/services/product-configuration.service';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent, CustomTextEreaComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { WebsitePageComponent } from '../../../shared/components/website-page/website-page.component';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';
import { WebsiteContent, validWebsiteContent } from '../../public/public-website.service';

@Component({
  selector: 'app-workspace-website',
  imports: [AvatarUploadComponent, PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, CustomTextEreaComponent, MatButtonModule, MatCardModule, LoadingButtonComponent, WebsitePageComponent],
  template: `
    <app-page-header />
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (editor(); as site) {
      <mat-card class="mb-25 border-radius action-surface"><mat-card-content>
        <h2>هویت بصری کسب‌وکار</h2>
        <p>لوگو و آیکن مرورگر بلافاصله عمومی می‌شوند، حتی پیش از انتشار محتوا. PNG، JPG یا WebP تا ۲ مگابایت.</p>
        @if (brandError()) { <p role="alert">{{ brandError() }}</p> }
        @if (brand(); as assets) {
          <div class="brand-assets">
            <section>
              <app-avatar-upload presentation="brand" label="لوگو" [selfPreview]="logoPreview" [selfVersion]="assets.logoVersion ?? undefined"
                [externalBusy]="brandBusy()" [size]="120" (selfFile)="changeBrand('logo', $event)" />
              <button mat-stroked-button color="warn" type="button" [disabled]="brandBusy() || !assets.logoVersion" (click)="changeBrand('logo', null)">حذف لوگو</button>
            </section>
            <section>
              <app-avatar-upload presentation="brand" label="آیکن مرورگر (favicon)" [selfPreview]="faviconPreview" [selfVersion]="assets.faviconVersion ?? undefined"
                [externalBusy]="brandBusy()" [size]="80" (selfFile)="changeBrand('favicon', $event)" />
              <button mat-stroked-button color="warn" type="button" [disabled]="brandBusy() || !assets.faviconVersion" (click)="changeBrand('favicon', null)">حذف آیکن</button>
            </section>
          </div>
        } @else {
          <app-loading-button label="دریافت وضعیت برند" type="button" [loading]="brandBusy()" (action)="loadBrand()" />
        }
        @if (brandBusy()) { <p role="status">در حال پردازش تصویر…</p> }
      </mat-card-content></mat-card>
      <mat-card class="mb-25 border-radius action-surface"><mat-card-content>
        <div class="website-status">
          <div>
            <h2>محتوای عمومی وب‌سایت</h2>
            <p>{{ site.published ? 'وب‌سایت منتشر شده است.' : 'وب‌سایت هنوز منتشر نشده است.' }}</p>
          </div>
          @if (site.published) {
            <a mat-stroked-button href="/" target="_blank" rel="noopener">مشاهده سایت منتشرشده</a>
          }
        </div>
        <p>اطلاعات این فرم پس از انتشار برای همه قابل مشاهده است. پیش‌نویس‌ها خصوصی می‌مانند.</p>
        <form [formGroup]="form" (ngSubmit)="change('save')">
          <section class="editor-section">
            <h3>بخش اصلی</h3>
            <app-custom-input controlName="title" label="عنوان عمومی" [validationErrors]="errors" />
            <app-custom-text-erea controlName="description" label="متن معرفی" [rows]="3" [validationErrors]="errors" />
          </section>
          <section class="editor-section">
            <h3>درباره ما</h3>
            <app-custom-text-erea controlName="about" label="توضیحات تکمیلی (اختیاری)" [rows]="5" [validationErrors]="errors" />
          </section>
          <section class="editor-section">
            <h3>راه‌های ارتباطی</h3>
            <app-custom-input controlName="contactPhone" label="تلفن عمومی (اختیاری)" [validationErrors]="errors" />
            <app-custom-text-erea controlName="contactAddress" label="نشانی عمومی (اختیاری)" [rows]="3" [validationErrors]="errors" />
            <p>بخش‌های اختیاری خالی در وب‌سایت نمایش داده نمی‌شوند.</p>
          </section>
          <div class="form-actions">
            <app-loading-button type="submit" label="ذخیره پیش‌نویس" [loading]="busy()"
              [disabled]="blocked() || form.invalid || !form.dirty" />
            <button type="button" mat-flat-button (click)="change('publish')"
              [disabled]="busy() || blocked() || form.dirty || !site.draft">انتشار پیش‌نویس</button>
            <button type="button" mat-stroked-button color="warn" (click)="change('unpublish')"
              [disabled]="busy() || blocked() || form.dirty || !site.published">لغو انتشار</button>
            <button type="button" mat-button (click)="back()" [disabled]="busy()">بازگشت</button>
          </div>
        </form>
      </mat-card-content></mat-card>
      @if (form.controls.title.value.trim()) {
        <h2>پیش‌نمایش پیش‌نویس</h2>
        <app-website-page [content]="previewContent()" />
      }
    } @else if (busy()) { <p role="status">در حال دریافت اطلاعات…</p> }
    @else { <button mat-button (click)="back()">بازگشت</button> }
  `,
  styles: `
    .brand-assets { display: flex; flex-wrap: wrap; gap: 2rem; }
    .brand-assets section { display: flex; flex-direction: column; align-items: center; gap: 1rem; }
    .website-status { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .website-status h2 { margin-top: 0; }
    .editor-section { border-top: 1px solid var(--borderColor); margin-top: 1.25rem; padding-top: 1rem; }
    .editor-section h3 { color: var(--headingColor); margin-bottom: 1rem; font-size: 1rem; }
    .form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; margin-top: 1rem; }
  `,
})
export class WorkspaceWebsiteComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/business'];
  private readonly service = inject(WorkspaceWebsiteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly product = inject(ProductConfigurationService);
  readonly brand = signal<TenantBrandState | null>(null);
  readonly brandBusy = signal(false);
  readonly brandError = signal('');
  readonly logoPreview = () => this.service.previewBrand('logo');
  readonly faviconPreview = () => this.service.previewBrand('favicon');
  loadBrand() {
    if (this.brandBusy()) return;
    this.brandBusy.set(true); this.brandError.set('');
    this.service.readBrand().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.brandBusy.set(false))).subscribe({
      next: value => this.brand.set(value),
      error: () => this.brandError.set('دریافت وضعیت برند ممکن نیست.'),
    });
  }
  changeBrand(slot: TenantBrandSlot, file: File | null) {
    const assets = this.brand();
    if (!assets || this.brandBusy()) return;
    if (file && (file.size > 2 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) {
      this.brandError.set('فرمت یا حجم تصویر معتبر نیست.'); return;
    }
    this.brandBusy.set(true); this.brandError.set('');
    this.service.changeBrand(slot, slot === 'logo' ? assets.logoVersion : assets.faviconVersion, file)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.brandBusy.set(false))).subscribe({
        next: value => { this.brand.set(value); this.product.applyTenantBrand(value); },
        error: () => { this.brand.set(null); this.brandError.set('تغییر تصویر تأیید نشد؛ وضعیت را دوباره دریافت کنید.'); },
      });
  }
  readonly editor = signal<WebsiteEditor | null>(null);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly errors = [{ type: 'required', message: 'عنوان الزامی است.' }, { type: 'maxlength', message: 'طول متن بیش از حد مجاز است.' }];
  override form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(400)] }),
    about: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(800)] }),
    contactPhone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    contactAddress: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });
  constructor() { super(inject(MatDialog)); }
  private apply(site: WebsiteEditor) {
    this.editor.set(site);
    this.form.reset({
      title: site.draft?.title ?? '', description: site.draft?.description ?? '',
      about: site.draft?.about ?? '', contactPhone: site.draft?.contactPhone ?? '',
      contactAddress: site.draft?.contactAddress ?? '',
    });
  }
  ngOnInit() {
    this.busy.set(true);
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: site => { this.apply(site); this.loadBrand(); }, error: () => this.error.set('دسترسی به مدیریت وب‌سایت تأیید نشد.'),
    });
  }
  override canDeactivate() { return (this.busy() || this.brandBusy()) ? false : super.canDeactivate(); }
  previewContent(): WebsiteContent {
    const raw = this.form.getRawValue();
    return { title: raw.title.trim(), description: raw.description.trim(),
      about: raw.about.trim() || null, contactPhone: raw.contactPhone.trim() || null,
      contactAddress: raw.contactAddress.trim() || null };
  }
  change(action: 'save' | 'publish' | 'unpublish') {
    const site = this.editor();
    const content = action === 'save' ? this.previewContent() : null;
    if (action === 'save' && !validWebsiteContent(content)) {
      this.error.set('متن یا عنوان واردشده معتبر نیست.');
      this.form.markAllAsTouched();
      return;
    }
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
