import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { AvatarUploadComponent } from './avatar-upload.component';
import { FileService } from './upload.service';

describe('AvatarUploadComponent upload lifecycle', () => {
  it('opens the picker once and removes editing controls in read-only mode', async () => {
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{ provide: FileService, useValue: {} }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const picker = root.querySelector<HTMLButtonElement>('button.avatar-picker')!;
    const input = root.querySelector<HTMLInputElement>('input[type=file]')!;
    let clicks = 0;
    input.click = () => { clicks++; };
    expect(picker.type).toBe('button');
    picker.click();
    expect(clicks).toBe(1);
    fixture.componentRef.setInput('externalBusy', true);
    fixture.detectChanges();
    expect(picker.disabled).toBe(true);
    picker.click();
    expect(clicks).toBe(1);
    fixture.componentRef.setInput('editable', false);
    fixture.detectChanges();
    expect(root.querySelector('.avatar-picker')).toBeNull();
    expect(root.querySelector('input[type=file]')).toBeNull();
  });

  it('clears busy on failure, prevents duplicate uploads and ignores destroyed requests', async () => {
    const requests: Subject<string>[] = [];
    const previews: string[] = [];
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: {
          uploadFile: () => { const stream = new Subject<string>(); requests.push(stream); return stream; },
          preview: (id: string) => { previews.push(id); return new Subject<Blob>(); },
        },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    const component = fixture.componentInstance;
    const values: (string | null)[] = [];
    component.registerOnChange(id => values.push(id));
    fixture.detectChanges();
    const choose = () => component.onFileChange({
      target: { files: [new File(['fixture'], 'avatar.png')], value: 'avatar.png' },
    } as unknown as Event);

    choose();
    choose();
    expect(requests).toHaveLength(1);
    expect(component.isUploading).toBe(true);
    requests[0].error({ status: 413 });
    fixture.detectChanges();
    expect(component.isUploading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('۱۶ مگابایت');
    expect(values).toEqual([]);

    choose();
    requests[1].next('accepted-id');
    requests[1].complete();
    expect(values).toEqual(['accepted-id']);
    expect(previews).toEqual(['accepted-id']);
    expect(component.isUploading).toBe(false);
    expect(component.uploadError).toBe('');

    choose();
    fixture.destroy();
    requests[2].next('late-id');
    expect(values).toEqual(['accepted-id']);
    expect(previews).toEqual(['accepted-id']);
  });

  it('does not request a preview for a read-only placeholder without media id', async () => {
    const previews: string[] = [];
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: { preview: (id: string) => { previews.push(id); return new Subject<Blob>(); } },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    fixture.componentRef.setInput('editable', false);
    fixture.componentRef.setInput('refresh', false);
    fixture.detectChanges();
    expect(previews).toEqual([]);
    expect(fixture.componentInstance.imageSrc).toBeNull();
    fixture.destroy();
  });

  it('keeps the previous value on forbidden upload and falls back on unavailable preview', async () => {
    const upload = new Subject<string>();
    const preview = new Subject<Blob>();
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: { uploadFile: () => upload, preview: () => preview },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    const component = fixture.componentInstance;
    const values: (string | null)[] = [];
    component.registerOnChange(id => values.push(id));
    component.writeValue('existing-id');
    preview.error({ status: 404 });
    expect(component.imageSrc).toBeNull();
    expect(component.previewError).toBe('پیش‌نمایش در دسترس نیست.');
    component.onFileChange({
      target: { files: [new File(['fixture'], 'avatar.png')], value: 'avatar.png' },
    } as unknown as Event);
    upload.error({ status: 403 });
    fixture.detectChanges();
    expect(component.isUploading).toBe(false);
    expect(component.imageId).toBe('existing-id');
    expect(component.uploadError).toBe('اجازه بارگذاری فایل را ندارید.');
    expect(values).toEqual([]);
    fixture.destroy();
  });

  it('uses only the entity avatar route and cancels stale rows even with the same media reference', async () => {
    const previews: { id: string; stream: Subject<Blob> }[] = [];
    const direct: string[] = [];
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: {
          preview: (id: string) => { direct.push(id); return new Subject<Blob>(); },
          previewUserAvatar: (id: string) => {
            const stream = new Subject<Blob>();
            previews.push({ id, stream });
            return stream;
          },
        },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    fixture.componentRef.setInput('value', 'media');
    fixture.componentRef.setInput('avatarUserId', 'user-1');
    fixture.detectChanges();
    expect(previews.map(x => x.id)).toEqual(['user-1']);
    expect(fixture.componentInstance.canEdit).toBe(false);
    fixture.componentRef.setInput('avatarUserId', 'user-2');
    fixture.detectChanges();
    expect(previews[0].stream.observed).toBe(false);
    expect(previews.map(x => x.id)).toEqual(['user-1', 'user-2']);
    previews[1].stream.error({ status: 404 });
    expect(fixture.componentInstance.imageSrc).toBeNull();
    fixture.componentRef.setInput('avatarUserId', null);
    fixture.detectChanges();
    expect(previews).toHaveLength(2);
    expect(direct).toEqual([]);
    fixture.destroy();
  });

  it('cancels a stale preview when the bound media id changes', async () => {
    const previews: Subject<Blob>[] = [];
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: { preview: () => { const stream = new Subject<Blob>(); previews.push(stream); return stream; } },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    const component = fixture.componentInstance;
    component.writeValue('first');
    component.writeValue('second');
    expect(previews[0].observed).toBe(false);
    previews[0].error({ status: 404 });
    expect(component.previewError).toBe('');
    previews[1].error({ status: 404 });
    expect(component.previewError).not.toBe('');
    fixture.destroy();
  });

  it('self-profile mode delegates selected files without a generic upload or target id', async () => {
    const previews: Subject<Blob>[] = [];
    const direct: string[] = [];
    const generic: File[] = [];
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{
        provide: FileService,
        useValue: {
          preview: (id: string) => { direct.push(id); return new Subject<Blob>(); },
          uploadFile: (file: File) => { generic.push(file); return new Subject<string>(); },
        },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    const component = fixture.componentInstance;
    const files: File[] = [];
    const values: (string | null)[] = [];
    component.selfFile.subscribe(file => files.push(file));
    component.registerOnChange(id => values.push(id));
    fixture.componentRef.setInput('selfPreview', () => { const s = new Subject<Blob>(); previews.push(s); return s; });
    fixture.componentRef.setInput('selfVersion', 'first');
    fixture.detectChanges();
    const file = new File(['fixture'], 'avatar.png', { type: 'image/png' });
    const choose = () => component.onFileChange({ target: { files: [file], value: 'avatar.png' } } as unknown as Event);
    choose();
    expect(files).toEqual([file]);
    expect(generic).toEqual([]);
    expect(values).toEqual([]);
    fixture.componentRef.setInput('externalBusy', true);
    fixture.detectChanges();
    choose();
    expect(files).toHaveLength(1);
    fixture.componentRef.setInput('selfVersion', 'second');
    fixture.detectChanges();
    expect(previews[0].observed).toBe(false);
    expect(previews).toHaveLength(2);
    previews[1].error({ status: 404 });
    expect(component.imageSrc).toBeNull();
    expect(direct).toEqual([]);
    fixture.destroy();
  });
});

describe('AvatarUploadComponent fallback', () => {
  it('uses a local placeholder for missing and broken images without retrying', async () => {
    await TestBed.configureTestingModule({
      imports: [AvatarUploadComponent],
      providers: [{ provide: FileService, useValue: {} }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarUploadComponent);
    fixture.componentRef.setInput('editable', false);
    fixture.componentInstance.imageSrc = 'blob:https://example.invalid/avatar';
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const image = root.querySelector<HTMLImageElement>('img.avatar-image');
    expect(image).toBeTruthy();
    image!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(root.querySelector('img.avatar-image')).toBeNull();
    expect(root.querySelector('.avatar-placeholder')).toBeTruthy();

    const empty = TestBed.createComponent(AvatarUploadComponent);
    empty.componentRef.setInput('editable', false);
    empty.detectChanges();
    expect(empty.nativeElement.querySelector('.avatar-placeholder')).toBeTruthy();
    expect(empty.nativeElement.querySelector('img.avatar-image')).toBeNull();
  });
});
