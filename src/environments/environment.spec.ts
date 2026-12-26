import { environment } from './environment';
import { environment as production } from './environment.prod';

describe('browser transport contract', () => {
  it('uses the same relative API and BFF paths in both environments', () => {
    expect(environment.apiUrl).toBe('/api');
    expect(environment.bffUrl).toBe('/bff');
    expect(production).toBe(environment);
  });
});
