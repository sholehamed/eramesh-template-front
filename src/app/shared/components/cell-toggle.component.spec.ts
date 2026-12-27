import { CellToggleComponent } from './cell-toggle.component';

describe('CellToggleComponent', () => {
  it('does not emit disabled state changes', () => {
    const toggle = new CellToggleComponent();
    const changes: boolean[] = [];
    toggle.toggleChanged.subscribe(value => changes.push(value));
    toggle.disabled = true;
    toggle.onToggleChange(true);
    toggle.disabled = false;
    toggle.onToggleChange(false);
    expect(changes).toEqual([false]);
  });
});
