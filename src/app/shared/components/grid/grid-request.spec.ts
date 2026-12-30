import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import type { PagedList } from './grid.component';
import { GridRequest } from './grid-request';

describe('GridRequest', () => {
  const page: PagedList = { pageNumber: 1, totalPages: 1, totalCount: 1, data: [{ id: 1 }] };

  function setup() {
    const list = signal<PagedList | null>(null);
    const state = TestBed.runInInjectionContext(() => new GridRequest(list));
    return { list, state };
  }

  it('ignores a stale response while the replacement is loading', () => {
    const { state, list } = setup();
    const previous = new Subject<PagedList>();
    const current = new Subject<PagedList>();
    state.load(previous);
    state.load(current);
    previous.next(page);
    expect(list()).toBeNull();
    expect(state.loading()).toBe(true);
    current.next(page);
    current.complete();
    expect(list()).toEqual(page);
    expect(state.loading()).toBe(false);
  });

  it('clears stale rows, limits retry and resets feedback after recovery', () => {
    const { state, list } = setup();
    state.load(of(page));
    for (const status of [401, 403, 500]) {
      state.load(throwError(() => ({ status })));
      expect(list()).toBeNull();
      expect(state.error()).toBeTruthy();
      expect(state.loading()).toBe(false);
      expect(state.allowRetry()).toBe(status === 500);
    }
    state.load(of(page));
    expect(state.error()).toBe('');
    expect(list()).toEqual(page);
  });
});
