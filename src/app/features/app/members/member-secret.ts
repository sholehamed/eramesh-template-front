import { InitialPassword } from './members.service';

export interface MemberSecret extends InitialPassword { userName: string; expiryLabel: string; }

export function toMemberSecret(receipt: InitialPassword | null | undefined, userName: string,
  now = Date.now()): MemberSecret | null {
  const expires = Date.parse(typeof receipt?.expiresAtUtc === 'string' ? receipt.expiresAtUtc : '');
  if (!receipt || typeof receipt.temporaryPassword !== 'string' || receipt.temporaryPassword.length !== 27 ||
      !/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}-){3}[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}$/.test(receipt.temporaryPassword) ||
      !Number.isFinite(expires) || expires <= now || expires - now > 61 * 60 * 1000)
    return null;
  return { temporaryPassword: receipt.temporaryPassword, expiresAtUtc: receipt.expiresAtUtc, userName,
    expiryLabel: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(expires) };
}
