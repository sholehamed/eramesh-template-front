import { Component, DestroyRef, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { ContactInboxService, Cursor, Details, Page } from './contact-inbox.service';

@Component({
  selector: 'app-contact-inbox',
  imports: [GridComponent, PageHeaderComponent, LoadingButtonComponent],
  templateUrl: './contact-inbox.component.html',
  styles: `
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block: 16px; }
    article { scroll-margin-top: 100px; background: var(--cardBgColor); color: var(--headingColor); border: 1px solid var(--borderColor);
      border-radius: 16px; padding: 18px; margin-bottom: 16px; overflow-wrap: anywhere; }
    .message { white-space: pre-wrap; color: var(--bodyColor); }
    [role=alert] { color: var(--errorColor); }
  `,
})
export class ContactInboxComponent implements OnInit {
  @ViewChild('detailPanel') set panel(element: ElementRef<HTMLElement> | undefined) {
    element?.nativeElement.focus();
  }
  private readonly api = inject(ContactInboxService);
  private readonly destroy = inject(DestroyRef);
  private readonly formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' });
  readonly busy = signal('');
  readonly error = signal('');
  readonly page = signal<Page | null>(null);
  readonly history = signal<(Cursor | null)[]>([null]);
  readonly selected = signal<Details | null>(null);
  readonly columns: GridColumn[] = [
    { key: 'senderName', label: 'فرستنده', type: 'text' },
    { key: 'received', label: 'زمان دریافت', type: 'text' },
  ];
  readonly rows = computed<PagedList>(() => {
    const data = (this.page()?.items ?? []).map(item => ({ ...item, received: this.date(item.receivedUtc) }));
    return { data, pageNumber: 1, totalPages: 1, totalCount: data.length };
  });

  date(utc: string) { return this.formatter.format(new Date(utc)); }
  ngOnInit() { this.load(); }

  load(direction: 'refresh' | 'previous' | 'next' = 'refresh') {
    const next = this.page()?.next;
    const history = direction === 'next' && next ? [...this.history(), next]
      : direction === 'previous' && this.history().length > 1 ? this.history().slice(0, -1) : [null];
    const cursor = history.at(-1) ?? null;
    if (this.busy()) return;
    this.busy.set('list');
    this.error.set('');
    this.selected.set(null);
    this.api.list(cursor).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(''))).subscribe({
      next: page => { this.history.set(history); this.page.set(page); },
      error: () => this.failed(),
    });
  }

  open(id: string) {
    if (this.busy()) return;
    this.error.set('');
    this.selected.set(null);
    this.busy.set(id);
    this.api.detail(id).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(''))).subscribe({
      next: message => this.selected.set(message),
      error: () => this.failed(),
    });
  }

  private failed() {
    this.page.set(null);
    this.selected.set(null);
    this.error.set('دریافت پیام‌ها ممکن نشد. دسترسی خود را بررسی کنید و دوباره تلاش کنید.');
  }
}
