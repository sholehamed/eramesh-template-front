import {
  Component,
  ElementRef,
  ViewChild,
  OnDestroy,
  forwardRef,
  ChangeDetectorRef,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { finalize, Observable, Subscription } from 'rxjs';
import { FileService } from './upload.service';

@Component({
  selector: 'app-avatar-upload',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './avatar-upload.component.html',
  styleUrls: ['./avatar-upload.component.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AvatarUploadComponent),
      multi: true,
    },
  ],
})
export class AvatarUploadComponent
  implements ControlValueAccessor, OnDestroy, OnChanges
{
  @Input() value: string | null = null;
  @Input() label: string | null = null;
  // undefined = ordinary owner-only media; null = entity mode with no valid target.
  @Input() avatarUserId: string | null | undefined = undefined;
  // Self-profile mode delegates only a local file selection to the caller.
  // Never send a generic media ID or target-user upload from this mode.
  @Input() selfPreview?: () => Observable<Blob>;
  @Input() selfVersion?: string;
  @Input() externalBusy = false;
  @Output() selfFile = new EventEmitter<File>();
  get canEdit(): boolean { return this.editable && (this.selfPreview !== undefined || this.avatarUserId === undefined); }

  // برای گرید معمولا false بگذار
  @Input() editable = true;

  // اگر خواستی سایز در گرید کوچک‌تر باشد
  @Input() presentation: 'avatar' | 'brand' = 'avatar';
  @Input() size = 120;
@Input() refresh=true
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  imageSrc: string | null = null;
  imageId: string | null = null;

  isUploading = false;
  uploadError = '';
  previewError = '';
  disabled = false;

  private uploadSubscription?: Subscription;
  private previewSubscription?: Subscription;
  private destroyed = false;
  private objectUrl: string | null = null;

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(
    private fileService: FileService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (this.selfPreview !== undefined) {
      if (changes['selfPreview'] || changes['selfVersion']) {
        this.uploadSubscription?.unsubscribe();
        this.imageId = null;
        this.uploadError = '';
        this.loadSelfPreview();
      }
      return;
    }
    if (changes['selfPreview'] || changes['avatarUserId']) this.clearPreview();
    if (changes['value'] || changes['avatarUserId'] || changes['selfPreview']) {
      this.setImageId(this.value);
    }
  }

  writeValue(value: string | null): void {
    if (this.selfPreview === undefined) this.setImageId(value);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  openFilePicker(): void {
    if (this.disabled || !this.canEdit || this.isUploading || this.externalBusy) return;

    this.onTouched();
    this.fileInput?.nativeElement.click();
  }

  onFileChange(event: Event): void {
    if (this.disabled || !this.canEdit || this.isUploading || this.externalBusy) return;

    const input = event.target as HTMLInputElement;

    if (!input.files?.length) return;

    const file = input.files[0];
    input.value = '';
    if (this.selfPreview !== undefined) this.selfFile.emit(file);
    else this.uploadFile(file);
  }

  reloadPreview(event?: Event): void {
    event?.stopPropagation();

    if (this.externalBusy || this.isUploading) return;
    if (this.selfPreview !== undefined) { this.loadSelfPreview(); return; }
    if (!this.imageId) return;

    this.loadImage(this.imageId);
  }

  private setImageId(value: string | null): void {
    this.uploadSubscription?.unsubscribe();
    this.previewSubscription?.unsubscribe();
    this.uploadError = '';
    this.previewError = '';
    if (value !== this.imageId) this.clearPreview();
    this.imageId = value;

    if (value) {
      this.loadImage(value);
    } else {
      this.clearPreview();
    }
  }

  private uploadFile(file: File): void {
    this.isUploading = true;
    this.uploadError = '';
    this.uploadSubscription = this.fileService.uploadFile(file).pipe(
      finalize(() => {
        this.isUploading = false;
        if (!this.destroyed) this.cdr.markForCheck();
      })
    ).subscribe({
      next: (imageId) => {
        this.previewSubscription?.unsubscribe();
        this.clearPreview();
        this.imageId = imageId;
        this.onChange(imageId);
        this.onTouched();
        if (this.imageId === imageId && !this.destroyed) this.loadImage(imageId);
      },
      error: (error) => {
        this.uploadError = error?.status === 413
          ? 'حجم فایل نباید از ۱۶ مگابایت بیشتر باشد.'
          : error?.status === 403
            ? 'اجازه بارگذاری فایل را ندارید.'
            : 'بارگذاری فایل انجام نشد. فایل را بررسی و دوباره تلاش کنید.';
        this.cdr.markForCheck();
      },
    });
  }

  private loadSelfPreview(): void {
    this.previewSubscription?.unsubscribe();
    this.clearPreview();
    this.previewError = '';
    const load = this.selfPreview, version = this.selfVersion;
    if (!load || version === undefined) return;
    this.previewSubscription = load().subscribe({
      next: blob => {
        if (this.destroyed || this.selfPreview !== load || this.selfVersion !== version) return;
        this.setPreview(blob);
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.destroyed || this.selfPreview !== load || this.selfVersion !== version) return;
        this.clearPreview();
        this.previewError = 'پیش‌نمایش در دسترس نیست.';
        this.cdr.markForCheck();
      },
    });
  }

  private loadImage(id: string): void {
    this.previewSubscription?.unsubscribe();
    this.previewError = '';
    const avatarUserId = this.avatarUserId;
    if (avatarUserId === null || avatarUserId === '') {
      this.clearPreview();
      return;
    }
    const request = avatarUserId === undefined
      ? this.fileService.preview(id)
      : this.fileService.previewUserAvatar(avatarUserId);
    this.previewSubscription = request.subscribe({
      next: (blob) => {
        if (this.imageId !== id || this.avatarUserId !== avatarUserId || this.destroyed) return;
        this.setPreview(blob);
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.imageId !== id || this.avatarUserId !== avatarUserId || this.destroyed) return;
        this.clearPreview();
        // Missing, pending and unowned media deliberately cannot be distinguished.
        this.previewError = 'پیش‌نمایش در دسترس نیست.';
        this.cdr.markForCheck();
      },
    });
  }

  private setPreview(blob: Blob): void {
    this.revokeObjectUrl();
    this.objectUrl = URL.createObjectURL(blob);
    this.imageSrc = this.objectUrl;
  }

  onPreviewError(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (!this.imageSrc || (image.currentSrc || image.src) !== this.imageSrc) return;
    this.clearPreview();
    this.previewError = 'پیش‌نمایش در دسترس نیست.';
    this.cdr.markForCheck();
  }

  private clearPreview(): void {
    this.revokeObjectUrl();
    this.imageSrc = null;
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.uploadSubscription?.unsubscribe();
    this.previewSubscription?.unsubscribe();
    this.revokeObjectUrl();
  }
}
