import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, finalize, switchMap } from 'rxjs';
import { GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { EffectiveDecision, EffectivePermissionReport, EffectiveSource, MembersService } from './members.service';

const decisions: Record<EffectiveDecision, string> = {
  account_inactive: 'حساب غیرفعال',
  duplicate_definition: 'تعریف تکراری مجوز',
  definition_inactive: 'تعریف غیرفعال مجوز',
  direct_conflict: 'تعارض مجوزهای مستقیم',
  direct_allow: 'اجازه مستقیم',
  direct_deny: 'منع مستقیم',
  role: 'نقش مستقیم',
  group_role: 'نقش از طریق گروه',
  owner_fallback: 'دسترسی مالک',
  no_definition: 'تعریف مجوز موجود نیست',
  not_granted: 'مجوز تخصیص نیافته',
};

function sourceLabel(source: EffectiveSource): string {
  switch (source.kind) {
    case 'role': return 'نقش مستقیم: ' + source.roleName;
    case 'group_role': return 'گروه: ' + source.groupName + ' / نقش: ' + source.roleName;
    default: return decisions[source.kind];
  }
}

@Component({
  selector: 'app-workspace-member-effective-permissions',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, RouterLink],
  templateUrl: './member-effective-permissions.component.html',
})
export class MemberEffectivePermissionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(MembersService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private memberId = '';
  readonly report = signal<EffectivePermissionReport | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly allowedCount = computed(() => this.report()?.items.filter(item => item.allowed).length ?? 0);
  readonly columns: GridColumn[] = [
    { key: 'name', label: 'مجوز', type: 'text' },
    { key: 'code', label: 'کد مجوز', type: 'text' },
    { key: 'kindLabel', label: 'نوع', type: 'text' },
    { key: 'definition', label: 'تعریف مجوز', type: 'text' },
    { key: 'result', label: 'نتیجه', type: 'text' },
    { key: 'reason', label: 'دلیل تصمیم', type: 'text' },
    { key: 'evidence', label: 'منابع احتمالی', type: 'text' },
  ];
  readonly list = computed<PagedList | null>(() => {
    const report = this.report();
    if (!report) return null;
    const count = report.items.length;
    const page = this.page();
    return { data: report.items.slice((page - 1) * 20, page * 20).map(item => ({
      ...item, kindLabel: item.kind === 'PAGE' ? 'صفحه' : 'عملیات',
      definition: item.registered ? 'فعال و یکتا' : 'فاقد تعریف فعال یکتا',
      result: item.allowed ? 'مجاز' : 'غیرمجاز',
      reason: decisions[item.decision],
      evidence: item.sources.map(sourceLabel).join('؛ ') + (item.moreSources ? '؛ منابع بیشتری وجود دارد' : '') || '—',
    })), pageNumber: page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count };
  });
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.memberId = params.get('memberId') ?? '';
      this.reload();
    });
  }
  load(query: GridQuery): void {
    const total = this.list()?.totalPages ?? 0;
    if (Number.isInteger(query.pageNumber) && query.pageNumber >= 1 && query.pageNumber <= total)
      this.page.set(query.pageNumber);
  }
  reload(): void {
    this.request?.unsubscribe();
    this.report.set(null);
    this.page.set(1);
    this.error.set('');
    this.loading.set(true);
    const id = this.memberId;
    this.request = this.service.capabilities().pipe(
      switchMap(caps => this.service.effectivePermissions(id, caps)),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)),
    ).subscribe({
      next: report => this.report.set(report),
      error: err => this.error.set(err.status === 401 || err.status === 403 ?
        'مجوز مشاهده دسترسی مؤثر تأیید نشد.' :
        err.status === 404 ? 'عضو در مستأجر جاری یافت نشد.' : 'دریافت گزارش دسترسی مؤثر ناموفق بود.'),
    });
  }
}
