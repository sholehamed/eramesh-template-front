import {
  Component,
  ElementRef,
  ViewChild,
  OnDestroy,
  forwardRef,
  ChangeDetectorRef,
  Input,
  OnChanges,
  SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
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
  get canEdit(): boolean { return this.editable && this.avatarUserId === undefined; }

  // برای گرید معمولا false بگذار
  @Input() editable = true;

  // اگر خواستی سایز در گرید کوچک‌تر باشد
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
    if (changes['avatarUserId']) this.clearPreview();
    if (changes['value'] || changes['avatarUserId']) {
      this.setImageId(this.value);
    }
  }

  writeValue(value: string | null): void {
    this.setImageId(value);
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
    if (this.disabled || !this.canEdit || this.isUploading) return;

    this.onTouched();
    this.fileInput?.nativeElement.click();
  }

  onFileChange(event: Event): void {
    if (this.disabled || !this.canEdit || this.isUploading) return;

    const input = event.target as HTMLInputElement;

    if (!input.files?.length) return;

    const file = input.files[0];
    this.uploadFile(file);

    input.value = '';
  }

  reloadPreview(event?: Event): void {
    event?.stopPropagation();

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
