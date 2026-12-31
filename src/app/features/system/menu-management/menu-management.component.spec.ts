import { buildMenuTree, filterMenus } from './menu-management.component';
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

describe('Menu search', () => {
  const tree = buildMenuTree([
    row('root', null), { ...row('a', 'root'), title: 'کاربران', route: '/users' },
    { ...row('b', 'root'), externalUrl: 'https://example.com' }
  ], 'category');
  it('keeps ancestors and matches Persian and Arabic spelling', () => {
    expect(filterMenus(tree, ' كاربران ')[0].children?.map(x => x.id)).toEqual(['a']);
    expect(filterMenus(tree, 'USERS')[0].children?.length).toBe(1);
    expect(filterMenus(tree, 'example')[0].children?.[0].id).toBe('b');
  });
  it('retains the subtree of a matching parent without changing the source', () => {
    expect(filterMenus(tree, 'root')[0].children?.length).toBe(2);
    expect(filterMenus(tree, 'missing')).toEqual([]);
    expect(filterMenus(tree, '  ')).toBe(tree);
    expect(tree[0].children?.length).toBe(2);
  });
});
