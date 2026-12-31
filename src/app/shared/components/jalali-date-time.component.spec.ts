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
});
