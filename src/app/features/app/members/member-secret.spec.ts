import { toMemberSecret } from './member-secret';

describe('member one-time credential display', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  const valid = { temporaryPassword: 'AAAAAA-AAAAAA-AAAAAA-AAAAAA', expiresAtUtc: '2026-01-01T13:00:00Z' };
  it('accepts only a valid bounded temporary credential', () => {
    expect(toMemberSecret(valid, 'staff', now)?.temporaryPassword).toBe(valid.temporaryPassword);
    expect(toMemberSecret({ ...valid, temporaryPassword: 'invalid' }, 'staff', now)).toBeNull();
    expect(toMemberSecret({ ...valid, expiresAtUtc: '2026-01-01T11:59:59Z' }, 'staff', now)).toBeNull();
    expect(toMemberSecret({ ...valid, expiresAtUtc: '2026-01-01T13:02:00Z' }, 'staff', now)).toBeNull();
    expect(toMemberSecret(null, 'staff', now)).toBeNull();
  });
});
