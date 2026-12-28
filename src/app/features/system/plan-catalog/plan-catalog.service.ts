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
export interface Price { billingCycle: string; currency: string; amount: number; }
export interface DraftDetails {
  id: string; planId: string; versionNumber: number; planCode: string; parentPlanVersionId: string | null;
  content: {
    displayTitle: string; displaySubtitle: string | null; badgeText: string | null;
    isRecommended: boolean; displayOrder: number; moduleCodes: string[] | null; prices: Price[] | null;
    capabilities: { code: string; booleanValue: boolean | null; integerValue: number | null;
      isUnlimited: boolean; modes: string[] | null }[] | null;
    displayItems: { kind: string; code: string | null; title: string; description: string | null;
      isHighlighted: boolean; sortOrder: number }[] | null;
  };
}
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
      }).pipe(map(result => ({ ...result, canCreate: hasSystemUiAccess(snapshot, 'system.plan-catalog.create') })));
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

  review(versionId: string) {
    const url = this.url + '/drafts/' + encodeURIComponent(versionId);
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog')) return throwError(() => new Error('access_denied'));
      return forkJoin({
        draft: this.http.get<DraftDetails>(url),
        preview: this.http.get<DraftPreview>(url + '/preview'),
      }).pipe(map(result => {
        if (result.draft.id !== versionId || result.preview.versionId !== versionId ||
          result.draft.versionNumber !== result.preview.versionNumber) throw new Error('draft_changed');
        return result;
      }));
    }));
  }
}
