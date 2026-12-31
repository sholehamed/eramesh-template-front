import { TestBed } from '@angular/core/testing';
import { JalaliDateTimeComponent } from './jalali-date-time.component';

describe('Jalali code validity editor', () => {
  it('keeps the local calendar day when changing time and emits UTC only on edit', () => {
    const fixture = TestBed.createComponent(JalaliDateTimeComponent);
    const picker = fixture.componentInstance;
    const values: string[] = [];
    picker.registerOnChange(value => values.push(value));
    picker.writeValue(new Date(2027, 2, 21, 14, 30).toISOString());
    fixture.detectChanges();
    expect(picker.hour).toBe(14);
    expect(picker.minute).toBe(30);
    expect(values).toEqual([]);
    picker.setTime(0, 5);
    expect(values).toEqual([new Date(2027, 2, 21, 0, 5).toISOString()]);
    picker.setDay(null);
    expect(values[1]).toBe('');
  });

  it('updates the local validity time through the shared picker and respects disabled state', async () => {
    const fixture = TestBed.createComponent(JalaliDateTimeComponent);
    const picker = fixture.componentInstance;
    const values: string[] = [];
    picker.registerOnChange(value => values.push(value));
    picker.writeValue(new Date(2027, 2, 21, 14, 30).toISOString());
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const selects = (fixture.nativeElement as HTMLElement).querySelectorAll('app-time-picker select');
    expect(Array.from(selects, el => (el as HTMLSelectElement).value)).toEqual(['14', '30']);
    const hour = selects.item(0) as HTMLSelectElement;
    hour.value = '0';
    hour.dispatchEvent(new Event('change'));
    expect(values).toEqual([new Date(2027, 2, 21, 0, 30).toISOString()]);
    picker.setDisabledState(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(hour.disabled).toBe(true);
  });
});
