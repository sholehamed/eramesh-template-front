import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { GridQuery, PagedList } from '../../../shared/components/grid-components';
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
export interface AdminLifecycle extends AdminRow { version: string; }
export interface AdminProfile { firstName: string; lastName: string; email: string; expectedVersion: string; }
export interface RoleGrantRow { id: string; name: string; isActive: boolean; isAssigned: boolean; canAssign: boolean; }
export interface PermissionGrantRow { id: string; name: string; code: string; isActive: boolean; isGranted: boolean | null; canAssign: boolean; }
export type GrantRow = RoleGrantRow | PermissionGrantRow;
export interface GrantPage extends PagedList { data: GrantRow[]; }
export interface GrantAuditEntry {
  id: string; actorUserId: string; kind: string; targetId: string; relatedId: string; action: string;
  previousGrant: boolean | null; currentGrant: boolean | null; occurredAtUtc: string;
}
export interface GrantAuditPage extends PagedList { data: GrantAuditEntry[]; }
export interface LifecycleAuditEntry {
  id: string; actorUserId: string; targetUserId: string; action: string; occurredAtUtc: string;
  previousIsActive: boolean | null; currentIsActive: boolean | null;
  previousIsLockedOut: boolean | null; currentIsLockedOut: boolean | null;
}
export interface DenialAuditEntry {
  id: string; actorUserId: string | null; httpMethod: string; routeTemplate: string; outcome: string; occurredAtUtc: string;
}
export interface LifecycleAuditPage extends PagedList { data: LifecycleAuditEntry[]; }
export interface DenialAuditPage extends PagedList { data: DenialAuditEntry[]; }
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
  lifecycle(id: string) {
    return this.http.get<AdminLifecycle>(this.baseUrl + encodeURIComponent(id) + '/lifecycle');
  }
  updateProfile(id: string, input: AdminProfile) {
    return this.http.put<AdminLifecycle>(this.baseUrl + encodeURIComponent(id) + '/profile', {
      firstName: input.firstName.trim(), lastName: input.lastName.trim(), email: input.email.trim(),
      expectedVersion: input.expectedVersion,
    });
  }
  setState(id: string, isActive: boolean, expectedVersion: string) {
    return this.http.put<AdminLifecycle>(this.baseUrl + encodeURIComponent(id) + '/state', { isActive, expectedVersion });
  }
  setLock(id: string, isLockedOut: boolean, expectedVersion: string) {
    return this.http.put<AdminLifecycle>(this.baseUrl + encodeURIComponent(id) + '/lock', { isLockedOut, expectedVersion });
  }
  grantPage(id: string, kind: 'roles' | 'permissions', query: GridQuery) {
    const search = query.filters.find(f => f.filterBy === '__global')?.value ?? '';
    const params = new HttpParams().set('pageNumber', query.pageNumber).set('pageSize', query.pageSize).set('search', search);
    return this.http.get<GrantPage>(this.baseUrl + encodeURIComponent(id) + '/' + kind, { params });
  }
  grantAudit(query: GridQuery) {
    const search = query.filters.find(f => f.filterBy === '__global')?.value ?? '';
    const params = new HttpParams().set('pageNumber', query.pageNumber).set('pageSize', query.pageSize).set('search', search);
    return this.http.get<GrantAuditPage>(this.baseUrl + 'grant-audit', { params });
  }
  lifecycleAudit(query: GridQuery) {
    const search = query.filters.find(f => f.filterBy === '__global')?.value ?? '';
    const params = new HttpParams().set('pageNumber', query.pageNumber).set('pageSize', query.pageSize).set('search', search);
    return this.http.get<LifecycleAuditPage>(this.baseUrl + 'lifecycle-audit', { params });
  }
  denialAudit(query: GridQuery) {
    const search = query.filters.find(f => f.filterBy === '__global')?.value ?? '';
    const params = new HttpParams().set('pageNumber', query.pageNumber).set('pageSize', query.pageSize).set('search', search);
    return this.http.get<DenialAuditPage>(this.baseUrl + 'denial-audit', { params });
  }
  setRole(id: string, roleId: string, assigned: boolean) {
    const url = this.baseUrl + encodeURIComponent(id) + '/roles/' + encodeURIComponent(roleId);
    return assigned ? this.http.put<void>(url, {}) : this.http.delete<void>(url);
  }
  setPermission(id: string, permissionId: string, granted: boolean | null) {
    const url = this.baseUrl + encodeURIComponent(id) + '/permissions/' + encodeURIComponent(permissionId);
    return granted === null ? this.http.delete<void>(url) : this.http.put<void>(url + (granted ? '/allow' : '/deny'), {});
  }
  issueInitialPassword(id: string) {
    return this.http.post<InitialPassword>(this.baseUrl + encodeURIComponent(id) + '/temporary-password', {});
  }
}
