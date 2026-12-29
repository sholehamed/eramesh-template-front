import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService, TenantBrowserSession } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';

export interface PersonalProfile {
  id: string; tenantId: string; userName: string; email: string | null;
  firstName: string | null; lastName: string | null; version: string; canEdit: boolean;
}
interface Names { firstName: string; lastName: string; }
const denied = () => new HttpErrorResponse({ status: 403 });
const invalid = () => new HttpErrorResponse({ status: 502 });
const versionPattern = /^[A-Za-z0-9+/]{11}=$/;
export const MAX_SELF_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_AVATAR_THUMBNAIL_BYTES = 512 * 1024;
const avatarMime = (mime: string) => ['image/jpeg', 'image/png', 'image/webp'].includes(mime);
const validName = (s: string) => s.length >= 1 && s.length <= 80 && !/\p{Cc}/u.test(s);

@Injectable({ providedIn: 'root' })
export class PersonalProfileService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly bff = inject(BffBrowserSessionService);
  private readonly url = environment.apiUrl + '/tenant/workspace/profile/me';

  context(): TenantBrowserSession | null { return this.workspace.session(); }

  private validate(row: PersonalProfile, session: TenantBrowserSession): PersonalProfile {
    if (this.context() !== session) throw denied();
    if (!row || typeof row.id !== 'string' || row.id.toLowerCase() !== session.user.id.toLowerCase() ||
        typeof row.tenantId !== 'string' || row.tenantId.toLowerCase() !== session.context.tenantId.toLowerCase() ||
        typeof row.userName !== 'string' || !row.userName.trim() ||
        (row.email !== null && typeof row.email !== 'string') ||
        (row.firstName !== null && typeof row.firstName !== 'string') ||
        (row.lastName !== null && typeof row.lastName !== 'string') ||
        typeof row.canEdit !== 'boolean' || typeof row.version !== 'string' ||
        (row.version !== '' && !versionPattern.test(row.version)) ||
        (row.canEdit && !versionPattern.test(row.version))) throw invalid();
    return row;
  }

  read(session: TenantBrowserSession): Observable<PersonalProfile> {
    if (!session || this.context() !== session) return throwError(denied);
    return this.http.get<PersonalProfile>(this.url).pipe(map(row => this.validate(row, session)));
  }

  previewAvatar(session: TenantBrowserSession): Observable<Blob> {
    if (!session || this.context() !== session) return throwError(denied);
    return this.http.get(this.url + '/avatar', { responseType: 'blob' }).pipe(map(blob => {
      if (this.context() !== session) throw denied();
      if (!(blob instanceof Blob) || !avatarMime(blob.type) || blob.size === 0 || blob.size > MAX_AVATAR_THUMBNAIL_BYTES)
        throw invalid();
      return blob;
    }));
  }

  replaceAvatar(session: TenantBrowserSession, profile: PersonalProfile, file: File): Observable<PersonalProfile> {
    if (!session || this.context() !== session) return throwError(denied);
    try { this.validate(profile, session); } catch (error) { return throwError(() => error); }
    if (!profile.canEdit) return throwError(denied);
    if (!file || file.size === 0) return throwError(() => new HttpErrorResponse({ status: 400 }));
    if (file.size > MAX_SELF_AVATAR_BYTES) return throwError(() => new HttpErrorResponse({ status: 413 }));
    if (!avatarMime(file.type)) return throwError(() => new HttpErrorResponse({ status: 415 }));

    return this.bff.csrf().pipe(
      switchMap(() => this.context() === session ? this.http.put<PersonalProfile>(this.url + '/avatar', file, {
        headers: { 'Content-Type': file.type, 'If-Match': '"' + profile.version + '"' },
      }) : throwError(denied)),
      map(row => {
        this.validate(row, session);
        if (!row.canEdit || row.version === profile.version || row.userName !== profile.userName ||
            row.email !== profile.email || row.firstName !== profile.firstName || row.lastName !== profile.lastName)
          throw invalid();
        return row;
      }),
    );
  }

  changePassword(session: TenantBrowserSession, currentPassword: string, newPassword: string): Observable<void> {
    if (!session || this.context() !== session) return throwError(denied);
    if (!currentPassword || currentPassword.length > 128 || newPassword.length < 15 || newPassword.length > 128 ||
        !newPassword.trim() || /\p{Cc}/u.test(newPassword) || currentPassword === newPassword) return throwError(invalid);
    return this.bff.csrf().pipe(
      switchMap(() => this.context() === session ?
        this.http.post<void>(this.url + '/password', { currentPassword, newPassword }, { observe: 'response' }) :
        throwError(denied)),
      map(response => {
        if (this.context() !== session) throw denied();
        if (response.status !== 204) throw invalid();
      }),
    );
  }

  logoutAll(session: TenantBrowserSession): Observable<void> {
    if (!session || this.context() !== session) return throwError(denied);
    return this.bff.logoutAll(() => this.context() === session);
  }

  update(session: TenantBrowserSession, profile: PersonalProfile, names: Names): Observable<PersonalProfile> {
    if (!session || this.context() !== session) return throwError(denied);
    try { this.validate(profile, session); } catch (error) { return throwError(() => error); }
    if (!profile.canEdit) return throwError(denied);
    const firstName = names.firstName.trim(), lastName = names.lastName.trim();
    if (!validName(firstName) || !validName(lastName)) return throwError(invalid);
    const body = { firstName, lastName, expectedVersion: profile.version };
    return this.bff.csrf().pipe(
      switchMap(() => this.context() === session ?
        this.http.put<PersonalProfile>(this.url, body) : throwError(denied)),
      map(row => {
        this.validate(row, session);
        if (row.firstName !== firstName || row.lastName !== lastName || row.userName !== profile.userName ||
            row.email !== profile.email || !row.canEdit) throw invalid();
        return row;
      }),
    );
  }
}
