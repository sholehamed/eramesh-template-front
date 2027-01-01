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
export interface ManualAttestation { receiptReference: string; paymentVerified: boolean; }
interface ExternalSettlementResult {
  ok: boolean; code: string; subscriptionId: string | null;
  order: (PendingOrder & { settlementKind: string; settlementReference: string; settledAtUtc: string }) | null;
}
const guid = (value: unknown): value is string => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
  value !== '00000000-0000-0000-0000-000000000000';
export function canAttestOrder(order: PendingOrder): boolean {
  return !!order && guid(order.id) && guid(order.tenantId) && guid(order.planVersionId) &&
    order.status === 'Pending' && order.currency === 'IRR' && ['monthly', 'yearly'].includes(order.billingCycle) &&
    [order.grossAmount, order.discountAmount, order.netAmount].every(x => Number.isSafeInteger(x) && x >= 0) &&
    order.netAmount > 0 && order.grossAmount === order.discountAmount + order.netAmount &&
    Number.isFinite(Date.parse(order.quotedAtUtc));
}
export function validAttestation(input: ManualAttestation): boolean {
  if (input?.paymentVerified !== true || typeof input.receiptReference !== 'string') return false;
  const length = input.receiptReference.trim().length;
  return length >= 6 && length <= 160 && !/[\x00-\x1f\x7f-\x9f]/.test(input.receiptReference);
}
export interface Price {
  billingCycle: string; currency: string; amount: number;
  isActive?: boolean; saleStartsAtUtc?: string | null; saleEndsAtUtc?: string | null; updateOfferMetadata?: boolean;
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

/** Localized explanation of the server-owned publication checks. Unknown codes remain diagnosable. */
export function publicationIssueLabel(issue: string): string {
  switch (issue) {
    case 'no_current_valid_price': return 'حداقل یک قیمت معتبر، فعال و منقضی‌نشده برای دوره ماهانه یا سالانه تعریف کنید.';
    case 'invalid_offer_window': return 'زمان پایان عرضه باید بعد از شروع باشد و تاریخ و ساعت معتبر باشند.';
    case 'invalid_prices': return 'مبالغ پایه باید عدد صحیح مثبت ریالی و حداکثر یک تریلیون ریال باشند.';
    case 'missing_title': return 'عنوان نمایشی پلن را وارد کنید.';
    case 'not_a_draft': return 'این نسخه دیگر پیش‌نویس نیست.';
    case 'plan_missing_or_inactive': return 'پلن موجود یا فعال نیست.';
    case 'plan_parent_version_mismatch':
    case 'invalid_parent_publication':
    case 'parent_version_wrong_plan':
    case 'parent_cycle_or_excessive_depth': return 'نسخه والد یا زنجیره ارث‌بری پلن معتبر نیست.';
    case 'unregistered_or_noncommercial_module': return 'یکی از ماژول‌ها ثبت نشده، غیرفعال یا غیرتجاری است.';
    case 'unknown_capability_definition': return 'یکی از قابلیت‌ها در کاتالوگ محصول ثبت نشده است.';
    case 'invalid_capability_owner': return 'ارتباط قابلیت با ماژول معتبر نیست.';
    case 'invalid_capability_value': return 'مقدار یکی از قابلیت‌ها یا محدودیت‌ها معتبر نیست.';
    case 'display_unowned_module': return 'یکی از موارد نمایشی به ماژولی خارج از پلن اشاره می‌کند.';
    case 'display_unowned_capability': return 'یکی از موارد نمایشی به قابلیتی خارج از پلن اشاره می‌کند.';
    case 'invalid_code_owned_resource_contract': return 'تعریف امکانات محصول در سرور معتبر نیست؛ با پشتیبانی تماس بگیرید.';
    default: return 'مورد نیازمند بررسی: ' + issue;
  }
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
        canRevise: hasSystemUiAccess(snapshot, 'system.plan-catalog.action.new-revision'),
        canAttest: hasSystemUiAccess(snapshot, 'system.plan-catalog.action.attest-external') })));
    }));
  }

  attestExternal(order: PendingOrder, input: ManualAttestation) {
    if (!canAttestOrder(order) || !validAttestation(input))
      return throwError(() => new Error('invalid_attestation'));
    const body: ManualAttestation = { receiptReference: input.receiptReference.trim(), paymentVerified: true };
    return this.access.snapshot().pipe(switchMap(snapshot => {
      if (!hasSystemUiAccess(snapshot, 'system.plan-catalog', 'system.plan-catalog.action.attest-external'))
        return throwError(() => new Error('access_denied'));
      return this.http.post<ExternalSettlementResult>(this.url + '/orders/' + order.id + '/confirm-external', body)
        .pipe(map(result => {
          const row = result?.order;
          if (result?.ok !== true || !['settled_and_activated', 'already_settled'].includes(result.code) ||
              !guid(result.subscriptionId) || !row || row.id !== order.id || row.tenantId !== order.tenantId ||
              row.planVersionId !== order.planVersionId || row.billingCycle !== order.billingCycle ||
              row.currency !== order.currency || row.grossAmount !== order.grossAmount ||
              row.discountAmount !== order.discountAmount || row.netAmount !== order.netAmount ||
              row.status !== 'Settled' || row.settlementKind !== 'ExternalManual' ||
              row.settlementReference !== body.receiptReference || !Number.isFinite(Date.parse(row.settledAtUtc)))
            throw new Error('invalid_receipt');
          // Do not retain or expose the sensitive receipt reference to the page.
          return undefined;
        }));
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
