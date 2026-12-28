import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Observable, Subscription, finalize, switchMap } from 'rxjs';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { AuditEntry, AuditKind, AuditPage, GroupAuditPage, RoleAuditPage, WorkspaceAuditService } from './workspace-audit.service';

const categories: Record<string, string> = {
  member: 'حساب عضو', member_role: 'نقش مستقیم عضو', group: 'گروه', group_member: 'عضویت گروه', group_role: 'نقش گروه', role: 'مشخصات نقش', role_permission: 'مجوز نقش',
};
const actions: Record<string, string> = {
  password_changed: 'تغییر رمز عبور توسط کاربر',
  create: 'ایجاد', create_inactive: 'ایجاد حساب غیرفعال', update: 'ویرایش', updated: 'ویرایش',
  state: 'تغییر وضعیت', grant: 'تخصیص', revoke: 'لغو تخصیص', reactivated: 'فعال‌سازی مجدد', suspended: 'تعلیق',
  invite_issued: 'صدور دعوت‌نامه', invite_submitted: 'تحویل دعوت به سرویس ارسال', invite_failed: 'خطای ارسال دعوت‌نامه',
  invite_activated: 'فعال‌سازی با دعوت‌نامه', temporary_password_issued: 'صدور رمز موقت',
};
const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'medium' });

function label(name?: string | null, id?: string | null): string { return name || id || '—'; }
function details(row: AuditEntry): string {
  const values: string[] = [];
  if (row.permissionCode || row.permissionId) values.push('مجوز: ' + label(row.permissionCode, row.permissionId));
  if (row.groupName || row.groupId) values.push('گروه: ' + label(row.groupName, row.groupId));
  if (row.roleName || row.roleId) values.push('نقش: ' + label(row.roleName, row.roleId));
  if (row.previousName != null || row.currentName != null)
    values.push('نام: ' + (row.previousName ?? '—') + ' ← ' + (row.currentName ?? '—'));
  if (row.previousActive != null || row.currentActive != null) {
    const status = (active?: boolean | null) => active == null ? '—' : active ? 'فعال' : 'غیرفعال';
    values.push('وضعیت: ' + status(row.previousActive) + ' ← ' + status(row.currentActive));
  }
  return values.join('؛ ') || '—';
}

@Component({
  selector: 'app-workspace-security-audit',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, MatCardModule, RouterLink],
  templateUrl: './workspace-audit.component.html',
})
export class WorkspaceAuditComponent implements OnInit {
  private readonly service = inject(WorkspaceAuditService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private id: string | null = null;
  readonly kind: AuditKind = this.route.snapshot.data['auditKind'] === 'groups' ? 'groups' :
    this.route.snapshot.data['auditKind'] === 'roles' ? 'roles' : 'members';
  readonly title = this.kind === 'groups' ? 'سوابق امنیتی گروه' : this.kind === 'roles' ? 'سوابق امنیتی نقش' : 'سوابق امنیتی اعضا';
  readonly backUrl = '/dashboard/' + this.kind;
  readonly report = signal<AuditPage | GroupAuditPage | RoleAuditPage | null>(null);
  readonly selectedMember = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly group = computed(() => {
    const report = this.report();
    return report && 'groupId' in report ? report : null;
  });
  readonly role = computed(() => {
    const report = this.report();
    return report && 'roleId' in report ? report : null;
  });
  readonly columns: GridColumn[] = [
    { key: 'time', label: 'زمان محلی', type: 'text' },
    { key: 'categoryLabel', label: 'بخش', type: 'text' },
    { key: 'actionLabel', label: 'رویداد', type: 'text' },
    { key: 'actor', label: 'عامل', type: 'text' },
    { key: 'target', label: 'عضو هدف', type: 'text' },
    { key: 'detail', label: 'جزئیات ثبت‌شده', type: 'text' },
  ];
  readonly list = computed<PagedList | null>(() => {
    const report = this.report();
    if (!report) return null;
    // The grid displays only the returned slice; the actual navigation uses HasNext
    // and never presents the count of this slice as a server-wide total.
    return { data: report.items.map(row => ({ ...row, time: dateFormat.format(new Date(row.occurredAtUtc)),
      categoryLabel: Object.hasOwn(categories, row.category) ? categories[row.category] : row.category,
      actionLabel: Object.hasOwn(actions, row.action) ? actions[row.action] : row.action,
      actor: label(row.actorUserName, row.actorUserId),
      target: label(row.targetUserName, row.targetUserId),
      detail: details(row) })), pageNumber: 1, totalPages: 1, totalCount: report.items.length };
  });
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = params.get(this.kind === 'groups' ? 'groupId' : this.kind === 'roles' ? 'roleId' : 'memberId');
      this.selectedMember.set(this.kind === 'members' ? this.id : null);
      this.load(1);
    });
  }
  reload(): void { this.load(this.page()); }
  next(): void {
    if (!this.loading() && this.report()?.hasNext && this.page() < 1000) this.load(this.page() + 1);
  }
  previous(): void {
    if (!this.loading() && this.page() > 1) this.load(this.page() - 1);
  }
  private load(page: number): void {
    this.request?.unsubscribe();
    this.report.set(null);
    this.page.set(page);
    this.loading.set(true);
    this.error.set('');
    const id = this.id;
    this.request = this.service.capabilities(this.kind).pipe(
      switchMap((caps): Observable<AuditPage | GroupAuditPage | RoleAuditPage> => this.kind === 'groups' ?
        this.service.groupPage(id ?? '', page, caps) : this.kind === 'roles' ?
          this.service.rolePage(id ?? '', page, caps) : this.service.memberPage(id, page, caps)),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)),
    ).subscribe({
      next: report => this.report.set(report),
      error: err => this.error.set(err.status === 401 || err.status === 403 ?
        'مجوز مشاهده سوابق امنیتی تأیید نشد.' :
        err.status === 404 ? 'مورد در مستأجر جاری یافت نشد.' :
        err.status === 503 ? 'سرویس سوابق امنیتی در دسترس نیست.' : 'دریافت سوابق امنیتی ناموفق بود.'),
    });
  }
}
