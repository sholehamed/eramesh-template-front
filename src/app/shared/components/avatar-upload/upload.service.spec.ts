import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { FileService, MAX_BUFFERED_UPLOAD_BYTES } from './upload.service';

describe('FileService buffered upload', () => {
  const url = environment.apiUrl + '/system/MediaStorage/MediaStorage/upload';
  let service: FileService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FileService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('rejects empty and oversized files without sending requests', () => {
    service.uploadFile(new File([], 'empty.png')).subscribe({
      next: () => { throw new Error('Empty upload succeeded'); },
      error: error => expect(error.status).toBe(400),
    });
    service.uploadFile(new File([new Uint8Array(MAX_BUFFERED_UPLOAD_BYTES + 1)], 'big.png')).subscribe({
      next: () => { throw new Error('Oversized upload succeeded'); },
      error: error => expect(error.status).toBe(413),
    });
    http.expectNone(url);
  });

  it('requests a user-bound thumbnail by user id, not a media id', () => {
    service.previewUserAvatar('user-id').subscribe(blob => expect(blob.type).toBe('image/png'));
    const req = http.expectOne({ method: 'GET', url: environment.apiUrl + '/system/Users/user-id/avatar' });
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['fixture'], { type: 'image/png' }));
  });

  it('preserves the multipart route and mediaId response', () => {
    const file = new File(['image'], 'avatar.png', { type: 'image/png' });
    service.uploadFile(file).subscribe(id => expect(id).toBe('synthetic-id'));
    const req = http.expectOne({ method: 'POST', url });
    expect(req.request.body.get('file')?.name).toBe(file.name);
    req.flush({ mediaId: 'synthetic-id', status: 'Pending' });
  });
});
