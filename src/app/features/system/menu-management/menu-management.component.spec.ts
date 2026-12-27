import { buildMenuTree } from './menu-management.component';
import { MenuDto } from './menu-management.model';
const row = (id: string, parentId: string | null, order = 1): MenuDto => ({
  id, parentId, categoryId: 'category', title: id, order, isActive: true, isHidden: false,
});
describe('Menu administration hierarchy', () => {
  it('builds a sorted nested tree from flat unordered rows without mutating input', () => {
    const rows = [row('child', 'parent'), row('second', null, 2), row('parent', null)];
    const roots = buildMenuTree(rows, 'category');
    expect(roots.map(x => x.id)).toEqual(['parent', 'second']);
    expect(roots[0].children?.map(x => x.id)).toEqual(['child']);
    expect(rows[0].children).toBeUndefined();
  });
  it('rejects unknown parents, cyclic links, duplicate identifiers and foreign categories', () => {
    expect(() => buildMenuTree([row('a', 'unknown')], 'category')).toThrow();
    expect(() => buildMenuTree([row('a', 'b'), row('b', 'a')], 'category')).toThrow();
    expect(() => buildMenuTree([row('a', null), row('a', null)], 'category')).toThrow();
    expect(() => buildMenuTree([{ ...row('a', null), categoryId: 'foreign' }], 'category')).toThrow();
  });
});
