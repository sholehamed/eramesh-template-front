import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';

export const MAX_BUFFERED_UPLOAD_BYTES = 16 * 1024 * 1024;

@Injectable({
  providedIn: 'root',
})
export class FileService {
  private readonly baseUrl =environment.apiUrl+'/system/MediaStorage/MediaStorage';

  constructor(private http: HttpClient) {}

  uploadFile(file: File): Observable<string> {
    if (file.size === 0)
      return throwError(() => new HttpErrorResponse({ status: 400 }));
    if (file.size > MAX_BUFFERED_UPLOAD_BYTES)
      return throwError(() => new HttpErrorResponse({ status: 413 }));

    const formData = new FormData();
    formData.append('file', file);

    return this.http
      .post<{ mediaId: string }>(this.baseUrl+'/upload', formData)
      .pipe(map((response) => response.mediaId));
  }

  previewUserAvatar(userId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/system/Users/${encodeURIComponent(userId)}/avatar`, {
      responseType: 'blob',
    });
  }

  preview(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/media/${id}/preview/3`, {
      responseType: 'blob',
    });
  }
}
