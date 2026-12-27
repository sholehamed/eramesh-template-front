import { readIdentityContinuation } from './identity-continuation';

describe('identity continuation', () => {
  const tenant = '/api/connect/authorize?response_type=code&login_context=tenant&tenant=salon-one&client_id=bff';
  it('accepts the exact local authorize endpoint for matching tenant and system', () => {
    expect(readIdentityContinuation(tenant, 'tenant', 'salon-one')?.tenant).toBe('salon-one');
    expect(readIdentityContinuation('/api/connect/authorize?response_type=code&login_context=system', 'system')?.tenant).toBeNull();
  });
  it('rejects arbitrary navigation, mismatched tenant/context, and ambiguous parameters', () => {
    for (const url of ['https://example.com' + tenant, '//example.com' + tenant, '/dashboard',
      tenant + '&tenant=other', tenant + '&login_context=system', tenant + '#fragment',
      tenant.replace('response_type=code', 'response_type=token')]) {
      expect(readIdentityContinuation(url, 'tenant')).toBeNull();
    }
    expect(readIdentityContinuation(tenant, 'tenant', 'other')).toBeNull();
    expect(readIdentityContinuation(tenant, 'system')).toBeNull();
  });
});
