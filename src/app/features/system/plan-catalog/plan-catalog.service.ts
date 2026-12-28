import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, switchMap, throwError, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SystemUiAccessService, hasSystemUiAccess } from '../../../shared/services/system-ui-access.service';

export interface PlanRow {
  id: string; code: string; name: string; isActive: boolean;
  parentPlanId: string | null; draftVersionId: string | null;
  latestVersionNumber: number | null; latestVersionStatus: string | null;
  publishedVersions: number; latestPublishedVersionId: string | null;
}
export interface NewPlan {
  code: string; name: string; description: string | null;
  parentPlanVersionId: string | null; displayTitle: string; displaySubtitle: string | null;
}
export interface CatalogOperation { ok: boolean; code: string; id: string | null; }
export interface CommercialModule { code: string; title: string; }
export interface PendingOrder {
  id: string; tenantId: string; planVersionId: string; status: string;
  billingCycle: string; currency: string; grossAmount: number; discountAmount: number;
  netAmount: number; quotedAtUtc: string;
}
export interface Price {
  billingCycle: string; currency: string; amount: number;
  isActive?: boolean; saleStartsAtUtc?: string | null; saleEndsAtUtc?: string | null;
}
export interface CommercialCapability {
  code: string; title: string; moduleCode: string; kind: 'Feature' | 'CountLimit' | 'PeriodQuota' | 'AllowedModes';
  valueKind: 'Boolean' | 'Integer' | 'ModeSet'; mergePolicy: string; unit: string | null;
}
export interface DraftDetails {
  id: string; planId: string; versionNumber: number; planCode: string; parentPlanVersionId: string | null;
  fingerprint: string;
  eligibleCapabilities: CommercialCapability[];
  content: {
    displayTitle: string; displaySubtitle: string | null; badgeText: string | null;
    isRecommended: boolean; displayOrder: number; moduleCodes: string[] | null; prices: Price[] | null;
    capabilities: { code: string; booleanValue: boolean | null; integerValue: number | null;
      isUnlimited: boolean; modes: string[] | null }[] | null;
    displayItems: { kind: string; code: string | null; title: string; description: string | null;
      isHighlighted: boolean; sortOrder: number }[] | null;
  };
}
export type DraftContent = DraftDetails['content'];
export type CapabilityValue = NonNullable<DraftContent['capabilities']>[number];
export type DisplayItem = NonNullable<DraftContent['displayItems']>[number];
export interface DraftPreview {
  versionId: string; versionNumber: number; fingerprint: string; canPublish: boolean;
  issues: string[]; effectiveModuleCodes: string[];
}

@Injectable({ providedIn: 'root' })
export class PlanCatalogService {
  private readonly http = inject(HttpClient);
  private readonly access = inject(SystemUiAccessService);
  private readonly url = environment.apiUrl + '/system/PlanCatalog';

  load() {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog')) return throwError(() => new Error('access_denied'));
      return forkJoin({
        plans: this.http.get<PlanRow[]>(this.url),
        modules: this.http.get<CommercialModule[]>(this.url + '/commercial-modules'),
        orders: this.http.get<PendingOrder[]>(this.url + '/orders/pending'),
      }).pipe(map(result => ({ ...result, canCreate: hasSystemUiAccess(snapshot, 'system.plan-catalog.create'), canEdit: hasSystemUiAccess(snapshot, 'system.plan-catalog.edit'),
        canRevise: hasSystemUiAccess(snapshot, 'system.plan-catalog.action.new-revision') })));
    }));
  }

  create(input: NewPlan) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.create'))
        return throwError(() => new Error('access_denied'));
      return this.http.post<CatalogOperation>(this.url, input).pipe(map(result => {
        if (result?.ok !== true || result.code !== 'draft_created' || !result.id) throw new Error('invalid_receipt');
        return result;
      }));
    }));
  }

  edit(versionId: string) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.edit'))
        return throwError(() => new Error('access_denied'));
      return forkJoin({
        draft: this.http.get<DraftDetails>(this.url + '/drafts/' + encodeURIComponent(versionId)),
        modules: this.http.get<CommercialModule[]>(this.url + '/commercial-modules'),
      }).pipe(map(result => {
        if (result.draft.id !== versionId || !/^[a-f0-9]{64}$/.test(result.draft.fingerprint))
          throw new Error('draft_changed');
        return result;
      }));
    }));
  }

  save(versionId: string, input: DraftContent, expectedFingerprint: string) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.edit') ||
          !/^[a-f0-9]{64}$/.test(expectedFingerprint))
        return throwError(() => new Error('access_denied_or_missing_version'));
      return this.http.put<CatalogOperation>(this.url + '/drafts/' + encodeURIComponent(versionId),
        { ...input, expectedFingerprint }).pipe(map(result => {
        if (result?.ok !== true || result.code !== 'draft_saved' || result.id !== versionId)
          throw new Error('invalid_receipt');
        return result;
      }));
    }));
  }

  revise(planId: string) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.action.new-revision'))
        return throwError(() => new Error('access_denied'));
      return this.http.post<CatalogOperation>(this.url + '/' + encodeURIComponent(planId) + '/drafts', {})
        .pipe(map(result => {
          if (result?.ok !== true || result.code !== 'revision_created' || !result.id) throw new Error('invalid_receipt');
          return result;
        }));
    }));
  }

  publish(versionId: string, fingerprint: string) {
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.action.publish') ||
          !/^[a-f0-9]{64}$/.test(fingerprint)) return throwError(() => new Error('access_denied_or_missing_version'));
      return this.http.post<CatalogOperation>(this.url + '/drafts/' + encodeURIComponent(versionId) + '/publish', { fingerprint })
        .pipe(map(result => {
          if (result?.ok !== true || result.code !== 'published' || result.id !== versionId)
            throw new Error('invalid_receipt');
          return result;
        }));
    }));
  }

  review(versionId: string) {
    const url = this.url + '/drafts/' + encodeURIComponent(versionId);
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog')) return throwError(() => new Error('access_denied'));
      return forkJoin({
        draft: this.http.get<DraftDetails>(url),
        preview: this.http.get<DraftPreview>(url + '/preview'),
      }).pipe(map(result => {
        if (result.draft.id !== versionId || result.preview.versionId !== versionId ||
          result.draft.versionNumber !== result.preview.versionNumber ||
          !/^[a-f0-9]{64}$/.test(result.draft.fingerprint) ||
          result.draft.fingerprint !== result.preview.fingerprint) throw new Error('draft_changed');
        return { ...result, canPublish: hasSystemUiAccess(snapshot, 'system.plan-catalog.action.publish') };
      }));
    }));
  }
}
