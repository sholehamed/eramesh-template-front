import { panelYear } from './footer.component';

describe('panel footer year', () => {
    it('changes at Nowruz in Tehran', () => {
        expect(panelYear(new Date('2026-03-20T20:29:59Z'))).toBe('۱۴۰۴');
        expect(panelYear(new Date('2026-03-20T20:30:00Z'))).toBe('۱۴۰۵');
    });
});
