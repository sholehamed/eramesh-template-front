import { AvatarUploadComponent } from '../../../shared/components/avatar-upload/avatar-upload.component';
import { ProductConfigurationService, TenantBrandState, TenantBrandSlot } from '../../../shared/services/product-configuration.service';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent, CustomTextEreaComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog.component';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { WEBSITE_SECTIONS, WEBSITE_SECTION_LABELS, WebsiteSection, websiteSections } from '../../../shared/components/website-page/website-content';
import { WebsitePageComponent } from '../../../shared/components/website-page/website-page.component';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';
import { WebsiteContent, validWebsiteContent } from '../../public/public-website.service';

@Component({
  selector: 'app-workspace-website',
  imports: [AvatarUploadComponent, PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, CustomTextEreaComponent, MatButtonModule, MatCardModule, LoadingButtonComponent, WebsitePageComponent],
  styleUrl: './workspace-website.component.scss',
  template: `
    <app-page-header />
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (editor(); as site) {
      <section class="website-summary action-surface" aria-label="وضعیت وب‌سایت">
        <div>
          <h2>وضعیت وب‌سایت</h2>
          <p class="publication-state" [class.published]="!!site.published && !blocked()">{{ publicationStatus() }}</p>
          <p>{{ blocked() ? 'اطلاعات نمایش‌داده‌شده مربوط به آخرین پاسخ تأییدشده است.' : site.published ? 'بازدیدکنندگان فقط نسخه منتشرشده را مشاهده می‌کنند.' : 'تا زمان انتشار، محتوای پیش‌نویس عمومی نیست.' }}</p>
        </div>
        @if (site.published && !blocked()) {
          <a mat-stroked-button href="/" target="_blank" rel="noopener">مشاهده سایت منتشرشده</a>
        }
      </section>
      <mat-card class="mb-25 border-radius action-surface website-card"><mat-card-content>
        <h2>هویت بصری کسب‌وکار</h2>
        <p>لوگو و آیکن مرورگر بلافاصله عمومی می‌شوند، حتی پیش از انتشار محتوا. PNG، JPG یا WebP تا ۲ مگابایت.</p>
        @if (brandError()) { <p role="alert">{{ brandError() }}</p> }
        @if (brand(); as assets) {
          <div class="brand-assets">
            <section>
              <app-avatar-upload presentation="brand" label="لوگو" [selfPreview]="logoPreview" [selfVersion]="assets.logoVersion ?? undefined"
                [externalBusy]="brandBusy() || confirming()" [size]="120" (selfFile)="changeBrand('logo', $event)" />
              <button mat-stroked-button color="warn" type="button" [disabled]="busy() || confirming() || brandBusy() || !assets.logoVersion" (click)="confirmRemoval('logo')">حذف لوگو</button>
            </section>
            <section>
              <app-avatar-upload presentation="brand" label="آیکن مرورگر (favicon)" [selfPreview]="faviconPreview" [selfVersion]="assets.faviconVersion ?? undefined"
                [externalBusy]="brandBusy() || confirming()" [size]="80" (selfFile)="changeBrand('favicon', $event)" />
              <button mat-stroked-button color="warn" type="button" [disabled]="busy() || confirming() || brandBusy() || !assets.faviconVersion" (click)="confirmRemoval('favicon')">حذف آیکن</button>
            </section>
          </div>
        } @else {
          <app-loading-button label="دریافت وضعیت برند" type="button" [loading]="brandBusy()" (action)="loadBrand()" />
        }
        @if (brandBusy()) { <p role="status">در حال پردازش تصویر…</p> }
      </mat-card-content></mat-card>
      <div class="editor-layout">
      <mat-card class="mb-25 border-radius action-surface website-card"><mat-card-content>
        <h2>محتوای عمومی وب‌سایت</h2>
        <p>اطلاعات این فرم پس از انتشار برای همه قابل مشاهده است. پیش‌نویس‌ها خصوصی می‌مانند.</p>
        <form [formGroup]="form" (ngSubmit)="change('save')">
          <section class="editor-section">
            <h3>ترتیب و نمایش بخش‌ها</h3>
            <p>معرفی اصلی همیشه نمایش داده می‌شود. بخش‌های اختیاری را مرتب یا مخفی کنید؛ متن ذخیره‌شده حذف نمی‌شود.</p>
            <div class="section-order">
              <div class="section-row"><strong>معرفی اصلی</strong><span>ثابت</span></div>
              @for (section of sections(); track section) {
                <div class="section-row">
                  <strong>{{ sectionLabels[section] }}</strong>
                  <div class="section-actions">
                    <button mat-button type="button" [attr.aria-label]="'انتقال به بالا: ' + sectionLabels[section]"
                      [disabled]="busy() || blocked() || confirming() || !canMoveSection(section, -1)" (click)="moveSection(section, -1)">بالا</button>
                    <button mat-button type="button" [attr.aria-label]="'انتقال به پایین: ' + sectionLabels[section]"
                      [disabled]="busy() || blocked() || confirming() || !canMoveSection(section, 1)" (click)="moveSection(section, 1)">پایین</button>
                    <button mat-stroked-button type="button" [disabled]="busy() || blocked() || confirming()" (click)="toggleSection(section)">مخفی کردن</button>
                  </div>
                </div>
              }
              @for (section of allSections; track section) {
                @if (!sections().includes(section)) {
                  <div class="section-row"><strong>{{ sectionLabels[section] }} (مخفی)</strong>
                    <button mat-stroked-button type="button" [disabled]="busy() || blocked() || confirming()" (click)="toggleSection(section)">نمایش</button>
                  </div>
                }
              }
            </div>
          </section>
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
            <app-loading-button type="submit" label="ذخیره پیش‌نویس" [loading]="pendingAction() === 'save'"
              [disabled]="busy() || confirming() || blocked() || form.invalid || !form.dirty" />
            <app-loading-button label="انتشار پیش‌نویس" [loading]="pendingAction() === 'publish'"
              [disabled]="busy() || brandBusy() || confirming() || blocked() || form.dirty || !site.draft || !hasUnpublishedDraft()"
              (action)="confirmPublication('publish')" />
            <button type="button" mat-stroked-button color="warn" (click)="confirmPublication('unpublish')"
              [disabled]="busy() || brandBusy() || confirming() || blocked() || form.dirty || !site.published">{{ pendingAction() === 'unpublish' ? 'در حال لغو انتشار…' : 'لغو انتشار' }}</button>
            <button type="button" mat-button (click)="back()" [disabled]="busy()">بازگشت</button>
          </div>
        </form>
      </mat-card-content></mat-card>
      <section class="preview-panel action-surface" aria-labelledby="preview-title">
        <h2 id="preview-title">پیش‌نمایش وب‌سایت</h2>
        <div class="action-toolbar preview-switch">
          <button mat-stroked-button type="button" [attr.aria-pressed]="previewMode() === 'draft'" (click)="previewMode.set('draft')">نسخه در حال ویرایش</button>
          @if (site.published) {
            <button mat-stroked-button type="button" [attr.aria-pressed]="previewMode() === 'published'" (click)="previewMode.set('published')">نسخه منتشرشده</button>
          }
        </div>
        @if (previewMode() === 'published' && site.published) {
          <app-website-page [content]="site.published" />
        } @else if (form.controls.title.value.trim()) {
          <p>این پیش‌نمایش شامل تغییرات ذخیره‌نشده نیز هست.</p>
          <app-website-page [content]="previewContent()" />
        } @else { <p>با وارد کردن عنوان، پیش‌نمایش صفحه شما نمایش داده می‌شود.</p> }
      </section>
      </div>
    } @else if (busy()) { <p role="status">در حال دریافت اطلاعات…</p> }
    @else { <div class="action-toolbar"><app-loading-button label="تلاش مجدد" [loading]="busy()" (action)="load()" /><button mat-stroked-button (click)="back()">بازگشت</button></div> }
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
    if (!assets || this.brandBusy() || this.confirming()) return;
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
  readonly allSections = WEBSITE_SECTIONS;
  readonly sectionLabels = WEBSITE_SECTION_LABELS;
  readonly editor = signal<WebsiteEditor | null>(null);
  readonly previewMode = signal<'draft' | 'published'>('draft');
  readonly confirming = signal(false);
  readonly pendingAction = signal<'save' | 'publish' | 'unpublish' | null>(null);
  readonly hasUnpublishedDraft = computed(() => {
    const site = this.editor();
    if (!site?.draft) return false;
    const published = site.published;
    if (!published) return true;
    const draft = site.draft;
    return (['title', 'description', 'about', 'contactPhone', 'contactAddress'] as const)
      .some(key => (draft[key] ?? '') !== (published[key] ?? '')) ||
      websiteSections(draft).join(',') !== websiteSections(published).join(',');
  });
  readonly publicationStatus = computed(() => {
    if (this.blocked()) return 'وضعیت انتشار نیاز به بررسی مجدد دارد';
    const site = this.editor();
    return site?.published ? (this.hasUnpublishedDraft() ? 'منتشر شده؛ پیش‌نویس جدید آماده انتشار است' : 'منتشر شده')
      : site?.draft ? 'پیش‌نویس ذخیره شده؛ منتشر نشده' : 'هنوز پیش‌نویسی ثبت نشده است';
  });
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly errors = [{ type: 'required', message: 'عنوان الزامی است.' }, { type: 'maxlength', message: 'طول متن بیش از حد مجاز است.' }];
  override form = new FormGroup({
    sections: new FormControl<WebsiteSection[]>([...WEBSITE_SECTIONS], { nonNullable: true }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(400)] }),
    about: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(800)] }),
    contactPhone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    contactAddress: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });
  readonly sections = toSignal(this.form.controls.sections.valueChanges, { initialValue: this.form.controls.sections.value });
  constructor() { super(inject(MatDialog)); }
  private apply(site: WebsiteEditor) {
    this.editor.set(site);
    if (!site.published) this.previewMode.set('draft');
    this.form.reset({
      sections: websiteSections(site.draft),
      title: site.draft?.title ?? '', description: site.draft?.description ?? '',
      about: site.draft?.about ?? '', contactPhone: site.draft?.contactPhone ?? '',
      contactAddress: site.draft?.contactAddress ?? '',
    });
  }
  ngOnInit() { this.load(); }
  load() {
    if (this.busy() || this.editor()) return;
    this.error.set('');
    this.busy.set(true);
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: site => { this.apply(site); this.loadBrand(); }, error: () => this.error.set('دسترسی به مدیریت وب‌سایت تأیید نشد.'),
    });
  }
  override canDeactivate() { return (this.busy() || this.brandBusy() || this.confirming()) ? false : super.canDeactivate(); }
  previewContent(): WebsiteContent {
    const raw = this.form.getRawValue();
    return { sections: [...raw.sections], title: raw.title.trim(), description: raw.description.trim(),
      about: raw.about.trim() || null, contactPhone: raw.contactPhone.trim() || null,
      contactAddress: raw.contactAddress.trim() || null };
  }
  toggleSection(section: WebsiteSection) {
    if (this.busy() || this.blocked() || this.confirming() || !this.allSections.includes(section)) return;
    const control = this.form.controls.sections;
    control.setValue(control.value.includes(section) ? control.value.filter(key => key !== section) : [...control.value, section]);
    control.markAsDirty();
  }
  canMoveSection(section: WebsiteSection, delta: -1 | 1) {
    const sections = this.sections();
    const from = sections.indexOf(section), to = from + delta;
    return from >= 0 && to >= 0 && to < sections.length;
  }
  moveSection(section: WebsiteSection, delta: -1 | 1) {
    if (this.busy() || this.blocked() || this.confirming()) return;
    const control = this.form.controls.sections;
    const sections = [...control.value];
    const from = sections.indexOf(section), to = from + delta;
    if (from < 0 || to < 0 || to >= sections.length) return;
    [sections[from], sections[to]] = [sections[to], sections[from]];
    control.setValue(sections);
    control.markAsDirty();
  }
  private confirm(title: string, message: string, acceptLabel: string, destructive: boolean, action: () => void) {
    if (this.confirming() || this.busy() || this.brandBusy()) return;
    this.confirming.set(true);
    this.dialog.open(ConfirmDialogComponent, { width: '420px', data: { title, message, acceptLabel, destructive } })
      .afterClosed().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.confirming.set(false)))
      .subscribe(accepted => { this.confirming.set(false); if (accepted === true) action(); });
  }
  confirmPublication(action: 'publish' | 'unpublish') {
    const site = this.editor();
    if (!site || this.blocked() || this.form.dirty ||
        (action === 'publish' ? !this.hasUnpublishedDraft() : !site.published)) return;
    this.confirm(action === 'publish' ? 'انتشار وب‌سایت' : 'لغو انتشار وب‌سایت',
      action === 'publish' ? 'پیش‌نویس ذخیره‌شده برای همه بازدیدکنندگان قابل مشاهده می‌شود.'
        : 'محتوای منتشرشده از دسترس عمومی خارج می‌شود؛ پیش‌نویس شما باقی می‌ماند.',
      action === 'publish' ? 'انتشار' : 'لغو انتشار', action === 'unpublish', () => this.change(action));
  }
  confirmRemoval(slot: TenantBrandSlot) {
    const assets = this.brand();
    if (!assets || !(slot === 'logo' ? assets.logoVersion : assets.faviconVersion)) return;
    this.confirm('حذف تصویر برند', 'این تصویر از وب‌سایت عمومی و فضای کاری حذف می‌شود.', 'حذف تصویر', true,
      () => this.changeBrand(slot, null));
  }
  change(action: 'save' | 'publish' | 'unpublish') {
    const site = this.editor();
    const content = action === 'save' ? this.previewContent() : null;
    if (action === 'save' && !validWebsiteContent(content)) {
      this.error.set('متن یا عنوان واردشده معتبر نیست.');
      this.form.markAllAsTouched();
      return;
    }
    if (!site || this.busy() || this.confirming() || this.blocked() ||
      (action === 'save' ? !this.form.dirty || !validWebsiteContent(content) : this.form.dirty) ||
      (action === 'publish' && !this.hasUnpublishedDraft()) || (action === 'unpublish' && !site.published)) return;
    this.busy.set(true); this.pendingAction.set(action); this.isSaving = true; this.error.set(''); this.message.set('');
    this.form.disable({ emitEvent: false });
    this.service.change(site, action, content).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false); this.pendingAction.set(null); this.isSaving = false;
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
