import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent, CustomToggleComponent, JalaliDateTimeComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { CapabilityValue, CommercialCapability, CommercialModule, DisplayItem, DraftDetails, PlanCatalogService, Price } from './plan-catalog.service';

import { isValidPlanPrice, MAX_PLAN_PRICE } from '../../../shared/util/plan-price';

const wholePrice: ValidatorFn = control => control.value === null || Number.isSafeInteger(control.value)
  ? null : { wholePrice: true };

interface CapabilityEditorRow extends CapabilityValue { modesText: string; }
const offerCycles = [
  { amount: 'monthly', active: 'monthlyActive', start: 'monthlyStart', end: 'monthlyEnd', label: 'ماهانه (اختیاری)' },
  { amount: 'yearly', active: 'yearlyActive', start: 'yearlyStart', end: 'yearlyEnd', label: 'سالانه (اختیاری)' },
] as const;
type OfferCycle = typeof offerCycles[number];
type OfferDate = OfferCycle['start'] | OfferCycle['end'];
const editorSteps = [
  { id: 'identity', title: 'مشخصات' },
  { id: 'prices', title: 'قیمت و عرضه' },
  { id: 'features', title: 'امکانات و سهمیه‌ها' },
  { id: 'display', title: 'محتوای نمایشی' },
  { id: 'preview', title: 'پیش‌نمایش' },
] as const;
type EditorStep = typeof editorSteps[number]['id'];

@Component({
  selector: 'app-plan-edit',
  imports: [LoadingButtonComponent, ReactiveFormsModule, FormsModule, MatCardModule, MatButtonModule, MatCheckboxModule, MatInputModule, MatFormFieldModule, MatSelectModule, CustomInputComponent, CustomToggleComponent, JalaliDateTimeComponent, PageHeaderComponent],
  template: `
    <app-page-header />
    @if (loading()) { <p role="status">در حال دریافت پیش‌نویس...</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (draft(); as current) {
      <form [formGroup]="form" (ngSubmit)="onWizardSubmit()">
        <mat-card class="mb-3 p-3">
          <h5>تکمیل پیش‌نویس — {{ current.planCode }} (نسخه {{ current.versionNumber }})</h5>
          <p class="step-status" role="status">مرحله {{ formatNumber(stepIndex() + 1) }} از {{ formatNumber(steps.length) }} · {{ form.dirty ? 'تغییرات ذخیره نشده' : 'پیش‌نویس ذخیره شده' }}</p>
          <nav class="step-nav" aria-label="مراحل تکمیل پلن">
            @for (item of steps; track item.id) {
              <button mat-stroked-button type="button" class="step-link"
                [class.current]="step() === item.id" [attr.aria-current]="step() === item.id ? 'step' : null"
                [disabled]="isSaving" (click)="selectStep(item.id)">{{ item.title }}</button>
            }
          </nav>
        </mat-card>
        <mat-card class="mb-25 p-3" [hidden]="step() !== 'identity'">
          <h5>مشخصات نمایشی پلن</h5>
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="displayTitle" label="عنوان نمایشی"
              [validationErrors]="requiredErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="displaySubtitle" label="زیرعنوان" /></div>
            <div class="col-md-6"><app-custom-input controlName="badgeText" label="نشان پلن" /></div>
            <div class="col-md-6"><app-custom-input controlName="displayOrder" type="number" label="ترتیب نمایش" /></div>
          </div>
          <mat-checkbox formControlName="isRecommended">پلن پیشنهادی</mat-checkbox>
        </mat-card>
        <mat-card class="mb-25 p-3" [hidden]="step() !== 'prices'">
          <h5>قیمت‌ها (ریال)</h5>
          <p>مبلغ پایه باید عدد صحیح مثبت (ریال) باشد؛ برای خرید بدون پرداخت از کد تخفیف ۱۰۰٪ استفاده کنید.</p>
          <div class="row">
            @for (cycle of offerCycles; track cycle.amount) {
              <div class="col-lg-6 mb-3">
                <div class="border rounded p-3 h-100">
                  <app-custom-input [controlName]="cycle.amount" type="number" [label]="cycle.label"
                    [validationErrors]="priceErrors" />
                  @if (form.controls[cycle.amount].value !== null) {
                    <app-custom-toggle [controlName]="cycle.active" label="عرضه فعال است" />
                    <app-jalali-date-time [formControlName]="cycle.start" label="شروع عرضه (اختیاری)" />
                    @if (form.controls[cycle.start].value !== null) {
                      <button mat-button type="button" [disabled]="isSaving || blocked()" (click)="clearDate(cycle.start)">حذف محدودیت شروع</button>
                    }
                    <app-jalali-date-time [formControlName]="cycle.end" label="پایان عرضه (اختیاری)" />
                    @if (form.controls[cycle.end].value !== null) {
                      <button mat-button type="button" [disabled]="isSaving || blocked()" (click)="clearDate(cycle.end)">حذف محدودیت پایان</button>
                    }
                    @if (offerWindowError(cycle); as message) { <p role="alert">{{ message }}</p> }
                  }
                </div>
              </div>
            }
          </div>
          <p>خالی گذاشتن مبلغ، آن دوره را حذف می‌کند. تاریخ خالی یعنی بدون محدودیت زمانی. عرضه از لحظه شروع تا پیش از لحظه پایان فعال است.</p>
          <p>با انتشار نسخه جدید، نسخه قبلی دیگر در کاتالوگ عمومی نمایش داده نمی‌شود؛ اگر شروع عرضه در آینده باشد، ممکن است تا آن زمان پلن قابل خرید نباشد.</p>
        </mat-card>
        <mat-card class="mb-25 p-3" [hidden]="step() !== 'features'">
          <h5>ماژول‌های تجاری مستقیم (اختیاری)</h5>
          <p>پلن پایه بدون ماژول تجاری هم قابل انتشار و خرید است. امکانات تجاری فقط با انتخاب ماژول‌های معتبر فعال می‌شوند.</p>
          @for (module of modules(); track module.code) {
            <mat-checkbox [checked]="selectedModules().includes(module.code)" [disabled]="isSaving || blocked()"
              (change)="toggleModule(module.code, $event.checked)">{{ module.title }}</mat-checkbox>
          } @empty { <p>ماژول تجاری ثبت‌شده‌ای برای این محصول وجود ندارد.</p> }
          @if (current.parentPlanVersionId) { <p>ماژول‌های ارث‌رسیده از والد در این بخش تغییر نمی‌کنند.</p> }
        </mat-card>
        <mat-card class="mb-25 p-3" [hidden]="step() !== 'features'">
          <h5>قابلیت‌ها و محدودیت‌های مستقیم (اختیاری)</h5>
          @if (availableCapabilities().length) {
            <mat-form-field>
              <mat-label>افزودن قابلیت ثبت‌شده</mat-label>
              <mat-select [value]="null" [disabled]="isSaving || blocked() || capabilities().length >= 100"
                (selectionChange)="addCapability($event.value)">
                @for (option of availableCapabilities(); track option.code) {
                  <mat-option [value]="option.code">{{ option.title }} ({{ option.code }})</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          @for (cap of capabilities(); track cap.code; let i = $index) {
            <div class="border rounded p-3 mb-2">
              <div class="d-flex align-items-center justify-content-between">
                <strong>{{ definition(cap.code)?.title || cap.code }}</strong>
                <button mat-button type="button" [disabled]="isSaving || blocked()" (click)="removeCapability(i)">حذف</button>
              </div>
              @if (definition(cap.code); as def) {
                <p>{{ cap.code }} — {{ def.moduleCode }} {{ def.unit || '' }}</p>
                @if (def.valueKind === 'Boolean') {
                  <mat-checkbox [checked]="cap.booleanValue === true" [disabled]="isSaving || blocked()"
                    (change)="changeCapability(i, { booleanValue: $event.checked })">فعال</mat-checkbox>
                } @else if (def.valueKind === 'Integer') {
                  <mat-checkbox [checked]="cap.isUnlimited" [disabled]="isSaving || blocked()"
                    (change)="changeCapability(i, { isUnlimited: $event.checked })">نامحدود</mat-checkbox>
                  @if (!cap.isUnlimited) {
                    <mat-form-field><mat-label>مقدار مجاز</mat-label>
                      <input matInput type="number" min="0" step="1" [disabled]="isSaving || blocked()"
                        [ngModelOptions]="{standalone:true}" [ngModel]="cap.integerValue"
                        (ngModelChange)="changeCapability(i, { integerValue: $event })">
                    </mat-form-field>
                  }
                } @else if (def.valueKind === 'ModeSet') {
                  <mat-form-field><mat-label>حالت‌های مجاز (با کاما جدا کنید)</mat-label>
                    <input matInput [disabled]="isSaving || blocked()" [ngModelOptions]="{standalone:true}"
                      [ngModel]="cap.modesText" (ngModelChange)="changeCapability(i, { modesText: $event })">
                  </mat-form-field>
                }
              } @else { <p role="status">این قابلیت در کاتالوگ معتبر فعلی موجود نیست؛ پیش از ذخیره آن را حذف کنید.</p> }
            </div>
          } @empty { <p>موردی تعریف نشده است. ابتدا یک ماژول دارای قابلیت ثبت‌شده انتخاب کنید.</p> }
        </mat-card>
        <mat-card class="mb-25 p-3" [hidden]="step() !== 'display'">
          <h5>موارد نمایشی پلن</h5>
          <button mat-stroked-button type="button" [disabled]="isSaving || blocked() || displayItems().length >= 100"
            (click)="addDisplay()">افزودن مورد نمایشی</button>
          @for (item of displayItems(); track $index; let i = $index) {
            <div class="border rounded p-3 my-2">
              <div class="row">
                <mat-form-field class="col-md-4"><mat-label>نوع مورد</mat-label>
                  <mat-select [disabled]="isSaving || blocked()" [value]="item.kind"
                    (selectionChange)="changeDisplay(i, { kind: $event.value, code: null })">
                    <mat-option value="Benefit">مزیت توضیحی</mat-option>
                    <mat-option value="Module">ماژول مستقیم</mat-option>
                    <mat-option value="Capability">قابلیت مستقیم</mat-option>
                  </mat-select>
                </mat-form-field>
                @if (item.kind !== 'Benefit') {
                  <mat-form-field class="col-md-4"><mat-label>مورد مرتبط</mat-label>
                    <mat-select [disabled]="isSaving || blocked()" [value]="item.code"
                      (selectionChange)="changeDisplay(i, { code: $event.value })">
                      @for (code of (item.kind === 'Module' ? selectedModules() : capabilityCodes()); track code) {
                        <mat-option [value]="code">{{ code }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }
                <mat-form-field class="col-md-4"><mat-label>ترتیب</mat-label>
                  <input matInput type="number" min="0" max="10000" [disabled]="isSaving || blocked()"
                    [ngModelOptions]="{standalone:true}" [ngModel]="item.sortOrder"
                    (ngModelChange)="changeDisplay(i, {sortOrder: $event})">
                </mat-form-field>
                <mat-form-field class="col-md-6"><mat-label>عنوان</mat-label>
                  <input matInput maxlength="200" [disabled]="isSaving || blocked()" [ngModelOptions]="{standalone:true}"
                    [ngModel]="item.title" (ngModelChange)="changeDisplay(i, {title: $event})">
                </mat-form-field>
                <mat-form-field class="col-md-6"><mat-label>توضیحات</mat-label>
                  <input matInput maxlength="1000" [disabled]="isSaving || blocked()" [ngModelOptions]="{standalone:true}"
                    [ngModel]="item.description" (ngModelChange)="changeDisplay(i, {description: $event})">
                </mat-form-field>
              </div>
              <mat-checkbox [checked]="item.isHighlighted" [disabled]="isSaving || blocked()"
                (change)="changeDisplay(i, {isHighlighted: $event.checked})">برجسته</mat-checkbox>
              <button mat-button type="button" [disabled]="isSaving || blocked()" (click)="removeDisplay(i)">حذف</button>
            </div>
          }
          <p>مزیت توضیحی فقط متن معرفی است و هیچ دسترسی یا سهمیه‌ای ایجاد نمی‌کند.</p>
        </mat-card>
        <mat-card class="mb-3 p-3" [hidden]="step() !== 'preview'">
          <h5>پیش‌نمایش محتوای کارت پلن</h5>
          <p>این خلاصهٔ پیش‌نویس است، نه پیشنهاد قابل خرید. قیمت‌ها و امکانات مؤثر پس از ذخیره توسط سرور بررسی می‌شوند.</p>
          <div class="preview-layout">
            <section class="preview-card" aria-label="محتوای نمایشی">
              @if (form.controls.badgeText.value || form.controls.isRecommended.value) {
                <span class="preview-badge">{{ form.controls.badgeText.value || 'پیشنهادی' }}</span>
              }
              <h5>{{ form.controls.displayTitle.value || 'بدون عنوان' }}</h5>
              @if (form.controls.displaySubtitle.value) { <p>{{ form.controls.displaySubtitle.value }}</p> }
              @for (cycle of offerCycles; track cycle.amount) {
                @if (form.controls[cycle.amount].value !== null) {
                  <div class="preview-price">
                    <strong>{{ formatNumber(form.controls[cycle.amount].value!) }}</strong>
                    <span>ریال / {{ cycle.amount === 'monthly' ? 'ماه' : 'سال' }}</span>
                    <span class="step-status">{{ offerStatus(cycle) }}</span>
                  </div>
                }
              }
              @if (form.controls.monthly.value === null && form.controls.yearly.value === null) {
                <p>هنوز قیمتی تعیین نشده است.</p>
              }
              @if (previewItems().length) {
                <h6>امکانات قابل نمایش</h6>
                <ul>
                  @for (item of previewItems(); track $index) {
                    <li>{{ item.title }}</li>
                  }
                </ul>
              }
            </section>
            <section aria-label="خلاصه تنظیمات">
              <h6>تنظیمات مستقیم</h6>
              <p>ماژول‌ها: {{ formatNumber(selectedModules().length) }}</p>
              <p>قابلیت‌ها و محدودیت‌ها: {{ formatNumber(capabilities().length) }}</p>
              <p>موارد معرفی: {{ formatNumber(displayItems().length) }}</p>
              @if (current.parentPlanVersionId) { <p>امکانات ارث‌رسیده در بررسی نهایی سرور مشخص می‌شوند.</p> }
              @if (form.invalid) { <p role="status">مشخصات یا قیمت‌ها نیاز به اصلاح دارند.</p> }
            </section>
          </div>
        </mat-card>
        <div class="d-flex flex-wrap gap-2 align-items-center">
          <button mat-button type="button" [disabled]="isSaving" (click)="back()">بازگشت به پلن‌ها</button>
          @if (stepIndex() > 0) {
            <button mat-stroked-button type="button" [disabled]="isSaving" (click)="moveStep(-1)">مرحله قبل</button>
          }
          @if (step() !== 'preview') {
            <button mat-flat-button type="button" [disabled]="isSaving" (click)="moveStep(1)">مرحله بعد</button>
          } @else {
            <app-loading-button type="submit" [loading]="isSaving" label="ذخیره و بررسی انتشار"
              loadingLabel="در حال ذخیره…" [disabled]="blocked() || !form.dirty" />
            @if (!form.dirty && !blocked()) {
              <button mat-stroked-button type="button" [disabled]="isSaving" (click)="reviewSaved()">بررسی انتشار</button>
            }
          }
        </div>
      </form>
    } @else if (!loading()) {
      <button mat-button (click)="back()">بازگشت به پلن‌ها</button>
    }
  `,
  styles: `
    :host [hidden] { display: none !important; }
    .step-nav { display: flex; flex-wrap: wrap; gap: .5rem; }
    .step-link.current { color: var(--headingColor); border-color: var(--primaryColor); background: var(--surfaceColor); font-weight: 600; }
    .step-status { color: var(--mutedColor); }
    .preview-layout { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 1.25rem; }
    .preview-card { padding: 1.25rem; border: 1px solid var(--borderColor); border-radius: 12px; background: var(--surfaceColor); overflow-wrap: anywhere; }
    .preview-badge { display: inline-block; font-weight: 600; color: var(--headingColor); margin-block-end: .75rem; }
    .preview-price { display: flex; flex-wrap: wrap; gap: .5rem; align-items: baseline; margin-block: .75rem; }
    .preview-price strong { color: var(--headingColor); font-size: 1.4rem; }
  `,
})
export class PlanEditComponent extends BaseFormComponent {
  override backUrl = ['/system/plan-catalog'];
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly steps = editorSteps;
  readonly step = signal<EditorStep>('identity');
  readonly stepIndex = computed(() => this.steps.findIndex(item => item.id === this.step()));
  readonly draft = signal<DraftDetails | null>(null);
  readonly modules = signal<CommercialModule[]>([]);
  readonly selectedModules = signal<string[]>([]);
  readonly definitions = signal<CommercialCapability[]>([]);
  readonly capabilities = signal<CapabilityEditorRow[]>([]);
  readonly displayItems = signal<DisplayItem[]>([]);
  readonly previewItems = computed(() => this.displayItems().filter(item => item.title.trim())
    .sort((a, b) => a.sortOrder - b.sortOrder));
  readonly capabilityCodes = computed(() => this.capabilities().map(c => c.code));
  readonly availableCapabilities = computed(() => this.definitions().filter(d =>
    this.selectedModules().includes(d.moduleCode) && !this.capabilityCodes().includes(d.code)));
  readonly loading = signal(true);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly requiredErrors = [{ type: 'required', message: 'وارد کردن این مقدار الزامی است' },
    { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است' }];
  readonly priceErrors = [{ type: 'min', message: 'مبلغ باید بیشتر از صفر باشد' },
    { type: 'max', message: 'مبلغ بیشتر از حد مجاز است' },
    { type: 'wholePrice', message: 'مبلغ باید عدد صحیح ریالی باشد' }];
  readonly offerCycles = offerCycles;
  override form = new FormGroup({
    displayTitle: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    displaySubtitle: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    badgeText: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    displayOrder: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(10000)] }),
    isRecommended: new FormControl(false, { nonNullable: true }),
    monthly: new FormControl<number | null>(null, [Validators.min(1), Validators.max(MAX_PLAN_PRICE), wholePrice]),
    yearly: new FormControl<number | null>(null, [Validators.min(1), Validators.max(MAX_PLAN_PRICE), wholePrice]),
    monthlyActive: new FormControl(true, { nonNullable: true }),
    yearlyActive: new FormControl(true, { nonNullable: true }),
    monthlyStart: new FormControl<string | null>(null),
    monthlyEnd: new FormControl<string | null>(null),
    yearlyStart: new FormControl<string | null>(null),
    yearlyEnd: new FormControl<string | null>(null),
  });

  constructor() {
    super(inject(MatDialog));
    const versionId = this.route.snapshot.paramMap.get('versionId') ?? '';
    this.service.edit(versionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.loading.set(false);
        const d = result.draft;
        const content = d.content;
        if (!Array.isArray(content.prices) || !Array.isArray(content.moduleCodes) ||
          !Array.isArray(content.capabilities) || !Array.isArray(content.displayItems) ||
          !Array.isArray(d.eligibleCapabilities) ||
          content.capabilities.some(cap => cap.integerValue !== null && !Number.isSafeInteger(cap.integerValue)) ||
          content.prices.some(p => p.currency !== 'IRR' || !['monthly', 'yearly'].includes(p.billingCycle)) ||
          new Set(content.prices.map(p => p.billingCycle)).size !== content.prices.length) {
          this.error.set('ساختار قیمت یا پیش‌نویس توسط این ویرایشگر پشتیبانی نمی‌شود.'); return;
        }
        // Keep unavailable existing modules visible so they are not silently dropped.
        const modules = [...result.modules, ...content.moduleCodes.filter(code => !result.modules.some(m => m.code === code))
          .map(code => ({ code, title: code + ' (غیرقابل عرضه)' }))];
        this.modules.set(modules);
        this.selectedModules.set([...content.moduleCodes]);
        this.definitions.set(d.eligibleCapabilities);
        this.capabilities.set(content.capabilities.map(cap => ({ ...cap, modesText: cap.modes?.join(', ') ?? '' })));
        this.displayItems.set(content.displayItems.map(item => ({ ...item })));
        this.form.patchValue({
          displayTitle: content.displayTitle, displaySubtitle: content.displaySubtitle ?? '',
          badgeText: content.badgeText ?? '', displayOrder: content.displayOrder,
          isRecommended: content.isRecommended,
          monthly: content.prices.find(p => p.billingCycle === 'monthly')?.amount ?? null,
          yearly: content.prices.find(p => p.billingCycle === 'yearly')?.amount ?? null,
        });
        for (const cycle of this.offerCycles) {
          const price = content.prices.find(p => p.billingCycle === cycle.amount);
          this.form.controls[cycle.active].setValue(price?.isActive ?? true);
          this.form.controls[cycle.start].setValue(price?.saleStartsAtUtc ?? null);
          this.form.controls[cycle.end].setValue(price?.saleEndsAtUtc ?? null);
        }
        this.form.markAsPristine(); this.draft.set(d);
      },
      error: () => { this.loading.set(false); this.error.set('دریافت پیش‌نویس ناموفق بود.'); },
    });
  }

  selectStep(step: EditorStep) {
    if (!this.isSaving) this.step.set(step);
  }

  moveStep(offset: -1 | 1) {
    const next = this.steps[this.stepIndex() + offset];
    if (next) this.selectStep(next.id);
  }

  onWizardSubmit() {
    if (this.step() === 'preview' && this.form.dirty) this.submit();
    else if (this.step() !== 'preview') this.moveStep(1);
  }

  formatNumber(value: number) { return new Intl.NumberFormat('fa-IR').format(value); }

  offerStatus(cycle: OfferCycle): string {
    if (!isValidPlanPrice(this.form.controls[cycle.amount].value)) return 'مبلغ نامعتبر';
    if (this.offerWindowError(cycle)) return 'زمان عرضه نامعتبر';
    if (!this.form.controls[cycle.active].value) return 'عرضه غیرفعال';
    const now = Date.now(), start = this.form.controls[cycle.start].value, end = this.form.controls[cycle.end].value;
    if (start && Date.parse(start) > now) return 'شروع در آینده';
    if (end && Date.parse(end) <= now) return 'عرضه پایان یافته';
    return 'عرضه فعال در پیش‌نویس';
  }

  clearDate(field: OfferDate) {
    if (this.isSaving || this.blocked()) return;
    this.form.controls[field].setValue(null);
    this.form.controls[field].markAsDirty();
  }

  offerWindowError(cycle: OfferCycle): string {
    if (this.form.controls[cycle.amount].value === null) return '';
    const start = this.form.controls[cycle.start].value, end = this.form.controls[cycle.end].value;
    if ([start, end].some(value => value !== null &&
        (!value.endsWith('Z') || !Number.isFinite(Date.parse(value))))) return 'تاریخ و ساعت معتبر انتخاب کنید یا محدودیت را حذف کنید.';
    if (start !== null && end !== null && Date.parse(start) >= Date.parse(end))
      return 'زمان پایان عرضه باید بعد از شروع باشد.';
    return '';
  }

  toggleModule(code: string, checked: boolean) {
    if (this.isSaving || this.blocked()) return;
    this.selectedModules.update(current => checked ? [...new Set([...current, code])] : current.filter(x => x !== code));
    this.form.markAsDirty();
  }
  definition(code: string) { return this.definitions().find(d => d.code === code); }
  addCapability(code: string) {
    if (this.isSaving || this.blocked() || this.capabilities().length >= 100) return;
    const def = this.availableCapabilities().find(d => d.code === code);
    if (!def) return;
    this.capabilities.update(rows => [...rows, {
      code, booleanValue: def.valueKind === 'Boolean' ? false : null,
      integerValue: def.valueKind === 'Integer' ? 0 : null,
      isUnlimited: false, modes: null, modesText: '',
    }]);
    this.form.markAsDirty();
  }
  changeCapability(index: number, patch: Partial<CapabilityEditorRow>) {
    if (this.isSaving || this.blocked()) return;
    this.capabilities.update(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
    this.form.markAsDirty();
  }
  removeCapability(index: number) {
    if (this.isSaving || this.blocked()) return;
    this.capabilities.update(rows => rows.filter((_, i) => i !== index));
    this.form.markAsDirty();
  }
  addDisplay() {
    if (this.isSaving || this.blocked() || this.displayItems().length >= 100) return;
    this.displayItems.update(rows => [...rows, { kind: 'Benefit', code: null, title: '', description: null,
      isHighlighted: false, sortOrder: rows.length }]);
    this.form.markAsDirty();
  }
  changeDisplay(index: number, patch: Partial<DisplayItem>) {
    if (this.isSaving || this.blocked()) return;
    this.displayItems.update(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
    this.form.markAsDirty();
  }
  removeDisplay(index: number) {
    if (this.isSaving || this.blocked()) return;
    this.displayItems.update(rows => rows.filter((_, i) => i !== index));
    this.form.markAsDirty();
  }

  private buildCapabilities(): CapabilityValue[] | null {
    const values: CapabilityValue[] = [];
    for (const row of this.capabilities()) {
      const def = this.definition(row.code);
      if (!def || !this.selectedModules().includes(def.moduleCode)) return null;
      const base = { code: row.code, booleanValue: null, integerValue: null, isUnlimited: false, modes: null };
      if (def.valueKind === 'Boolean' && typeof row.booleanValue === 'boolean') {
        values.push({ ...base, booleanValue: row.booleanValue });
      } else if (def.valueKind === 'Integer') {
        if (row.isUnlimited) values.push({ ...base, isUnlimited: true });
        else if (row.integerValue !== null && Number.isSafeInteger(row.integerValue) && row.integerValue >= 0)
          values.push({ ...base, integerValue: row.integerValue });
        else return null;
      } else if (def.valueKind === 'ModeSet') {
        const modes = row.modesText.split(',').map(x => x.trim());
        if (modes.length > 24 || modes.some(x => x.length > 40 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(x)) ||
            new Set(modes).size !== modes.length) return null;
        values.push({ ...base, modes });
      } else return null;
    }
    return values;
  }
  override get hasPendingChanges() { return this.isSaving || super.hasPendingChanges; }
  override canDeactivate() { return this.isSaving ? false : super.canDeactivate(); }

  reviewSaved() {
    const current = this.draft();
    if (!current || this.isSaving || this.blocked() || this.form.dirty) return;
    this.openReview(current.id);
  }

  private openReview(versionId: string) {
    void this.router.navigate(this.backUrl, { queryParams: { review: versionId } });
  }

  submit() {
    const current = this.draft();
    if (!current || this.isSaving || this.blocked()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.selectStep(this.form.controls.monthly.invalid || this.form.controls.yearly.invalid ? 'prices' : 'identity');
      this.error.set('لطفاً مقادیر نامعتبر فرم را اصلاح کنید.');
      return;
    }
    const value = this.form.getRawValue();
    if (!value.displayTitle.trim() || !Number.isInteger(value.displayOrder)) {
      this.selectStep('identity'); this.error.set('عنوان و ترتیب نمایش معتبر نیست.'); return;
    }
    const prices: Price[] = [];
    for (const cycle of this.offerCycles) {
      const amount = value[cycle.amount];
      if (amount !== null) {
        const windowError = this.offerWindowError(cycle);
        if (windowError) { this.selectStep('prices'); this.error.set(windowError); return; }
        if (!isValidPlanPrice(amount)) {
          this.selectStep('prices'); this.error.set('مبلغ معتبر نیست.'); return;
        }
        prices.push({ billingCycle: cycle.amount, currency: 'IRR', amount,
          isActive: value[cycle.active], saleStartsAtUtc: value[cycle.start],
          saleEndsAtUtc: value[cycle.end], updateOfferMetadata: true });
      }
    }
    const capabilities = this.buildCapabilities();
    if (!capabilities) { this.selectStep('features'); this.error.set('مقادیر قابلیت‌ها یا اتصال آن‌ها به ماژول انتخابی معتبر نیست.'); return; }
    const displayItems = this.displayItems().map(item => ({ ...item,
      title: item.title.trim(), description: item.description?.trim() || null }));
    if (displayItems.some(item => !item.title || item.title.length > 200 ||
        (item.description?.length ?? 0) > 1000 || !Number.isInteger(item.sortOrder) ||
        item.sortOrder < 0 || item.sortOrder > 10000 ||
        (item.kind === 'Module' ? !item.code || !this.selectedModules().includes(item.code) :
         item.kind === 'Capability' ? !item.code || !capabilities.some(cap => cap.code === item.code) :
         item.kind !== 'Benefit' || item.code !== null))) {
      this.selectStep('display'); this.error.set('عنوان، ترتیب یا ارتباط موارد نمایشی معتبر نیست.'); return;
    }
    this.isSaving = true; this.error.set(''); this.form.disable();
    this.service.save(current.id, {
      ...current.content, displayTitle: value.displayTitle.trim(),
      displaySubtitle: value.displaySubtitle.trim() || null, badgeText: value.badgeText.trim() || null,
      displayOrder: value.displayOrder, isRecommended: value.isRecommended,
      moduleCodes: this.selectedModules(), prices, capabilities, displayItems,
    }, current.fingerprint).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.isSaving = false; this.blocked.set(true); this.form.markAsPristine(); this.openReview(current.id); },
      error: () => {
        this.isSaving = false; this.blocked.set(true);
        this.error.set('ذخیره تأیید نشد؛ ممکن است پیش‌نویس تغییر کرده باشد. برای بررسی و ادامه، پیش‌نویس را مجدداً باز کنید.');
      },
    });
  }
}
