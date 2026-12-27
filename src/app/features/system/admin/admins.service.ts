import { Injectable } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { BaseService } from '../../../shared/services/base.service';

export interface AdminRow {
  id: string;
  userName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  isActive: boolean;
  isLockedOut: boolean;
}
export type CreatedAdmin = Omit<AdminRow, 'isLockedOut'>;
export interface InitialPassword { temporaryPassword: string; expiresAtUtc: string; }

@Injectable({ providedIn: 'root' })
export class AdminsService extends BaseService {
  constructor() { super('/system/Admins/'); }

  // Explicit allowlist; never submit password, state, TenantId or grants.
  override create(form: FormGroup) {
    const { userName, email, firstName, lastName } = form.getRawValue();
    return this.http.post<CreatedAdmin>(this.baseUrl, {
      userName: userName.trim(), email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim(),
    });
  }
  issueInitialPassword(id: string) {
    return this.http.post<InitialPassword>(this.baseUrl + encodeURIComponent(id) + '/temporary-password', {});
  }
}
