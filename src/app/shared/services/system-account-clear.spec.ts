import { TokenStorageService } from './token-storage.service';

describe('System account cleanup', () => {
  it('clears tokens and account metadata while preserving unrelated preferences', () => {
    const storage = new TokenStorageService();
    const preference = 'test-panel-theme';
    try {
      localStorage.setItem(preference, 'dark');
      storage.setTokens('test-access', 'test-refresh');
      storage.setUserInfo('name', 'tenant-id', 'tenant', 'picture', 'system', 'username', 'subject');
      storage.clear();
      expect([
        storage.getAccessToken(), storage.getRefreshToken(), storage.getUserFullname(),
        storage.getUsertenant(), storage.getUsertenantId(), storage.getAccountType(),
        storage.getUserPicture(), storage.getUsername(), storage.getUserSub(),
      ]).toEqual(Array(9).fill(null));
      expect(localStorage.getItem(preference)).toBe('dark');
    } finally {
      storage.clear();
      localStorage.removeItem(preference);
    }
  });
});
