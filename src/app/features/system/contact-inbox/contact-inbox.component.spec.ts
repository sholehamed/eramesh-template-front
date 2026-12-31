import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ContactInboxComponent } from './contact-inbox.component';
import { ContactInboxService, Cursor } from './contact-inbox.service';

describe('Contact inbox', () => {
  it('preserves cursor precision, returns to page one and clears private data on failure', () => {
    const next = { id: 'a', receivedUtc: '2030-01-01T10:00:00.1234567Z' };
    const calls: (Cursor | null)[] = [];
    TestBed.configureTestingModule({ providers: [{ provide: ContactInboxService, useValue: {
      list: (cursor: Cursor | null) => {
        calls.push(cursor);
        return of({ items: [], next: cursor ? null : next });
      },
      detail: (id: string) => id === 'a' ? of({ ...next, message: 'پیام' }) : throwError(() => new Error()),
    } }] });
    const page = TestBed.runInInjectionContext(() => new ContactInboxComponent());
    page.load();
    page.load('next');
    page.load('previous');
    expect(calls).toEqual([null, next, null]);
    page.open('a');
    expect(page.selected()?.message).toBe('پیام');
    page.open('b');
    expect(page.selected()).toBeNull();
    expect(page.page()).toBeNull();
    expect(page.error()).toBeTruthy();
  });
});
