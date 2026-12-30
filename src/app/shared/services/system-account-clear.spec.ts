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

describe('Account picture storage', () => {
  it('ignores legacy placeholders and removes stale pictures on account change', () => {
    const storage = new TokenStorageService();
    try {
      for (const value of ['null', 'undefined', '  ']) {
        localStorage.setItem('picture', value);
        expect(storage.getUserPicture()).toBeNull();
      }
      storage.setUserInfo('A', '', '', ' photo-id ', 'system', 'one', '1');
      expect(storage.getUserPicture()).toBe('photo-id');
      storage.setUserInfo('B', '', '', null, 'system', 'two', '2');
      expect(localStorage.getItem('picture')).toBeNull();
      expect(storage.getUserPicture()).toBeNull();
    } finally {
      storage.clear();
    }
  });
});
