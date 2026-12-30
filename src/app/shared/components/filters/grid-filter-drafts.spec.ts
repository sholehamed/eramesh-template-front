import { TestBed } from '@angular/core/testing';
import { TextFilterComponent } from './text-filter.component';
import { SelectFilterComponent } from './select-filter.component';

describe('Grid filter drafts', () => {
  it('clears only the text draft and cancels without a query', () => {
    const fixture = TestBed.createComponent(TextFilterComponent);
    let writes = 0;
    let closes = 0;
    fixture.componentRef.setInput('grid', {
      filterValue: () => 'READ',
      closeFilter: () => closes++,
      setColumnFilter: () => writes++,
    });
    fixture.componentRef.setInput('field', 'code');
    fixture.componentRef.setInput('label', 'کد');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector<HTMLInputElement>('app-custom-input input')?.value).toBe('READ');
    host.querySelector<HTMLButtonElement>('button[mat-button]')!.click();
    expect(fixture.componentInstance.draft.value).toBe('');
    host.querySelector<HTMLButtonElement>('button[mat-stroked-button]')!.click();
    expect(closes).toBe(1);
    expect(writes).toBe(0);
  });

  it('restores a serialized boolean and publishes the typed value only on apply', () => {
    const fixture = TestBed.createComponent(SelectFilterComponent);
    const writes: unknown[][] = [];
    fixture.componentRef.setInput('grid', {
      filterValue: () => 'false',
      closeFilter: () => {},
      setColumnFilter: (...args: unknown[]) => writes.push(args),
    });
    fixture.componentRef.setInput('field', 'isActive');
    fixture.componentRef.setInput('options', [{ id: false, name: 'غیرفعال' }]);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-custom-select mat-select')).toBeTruthy();
    expect(writes).toEqual([]);
    host.querySelector<HTMLButtonElement>('button[mat-flat-button]')!.click();
    expect(writes).toEqual([['isActive', false, 'Equals']]);
  });
});
