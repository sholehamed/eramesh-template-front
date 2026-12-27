import type { LoginContext } from '../../../services/auth.service';

export interface IdentityContinuation { url: string; context: LoginContext; tenant: string | null; }

// Only resume the exact local OpenIddict authorize endpoint; the server
// revalidates the original request, client, callback and authenticated scope.
export function readIdentityContinuation(value: string | undefined, context: string, tenant?: string): IdentityContinuation | null {
  if (typeof value !== 'string' || value.length > 8192 ||
      !value.startsWith('/api/connect/authorize?') || /[\\#\p{Cc}]/u.test(value) ||
      (context !== 'tenant' && context !== 'system')) return null;
  const query = new URLSearchParams(value.slice('/api/connect/authorize?'.length));
  const contexts = query.getAll('login_context');
  const tenants = query.getAll('tenant');
  if (contexts.length !== 1 || contexts[0] !== context || query.getAll('response_type').length !== 1 ||
      query.get('response_type') !== 'code') return null;
  if (context === 'tenant') {
    if (tenants.length !== 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenants[0]) ||
        (tenant !== undefined && tenant !== tenants[0])) return null;
    return { url: value, context, tenant: tenants[0] };
  }
  if (tenants.length || tenant) return null;
  return { url: value, context, tenant: null };
}
