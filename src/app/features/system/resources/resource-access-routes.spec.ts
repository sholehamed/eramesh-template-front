import moduleRoutes from '../modules/modules.routes';
import resourceRoutes from './resources.routes';
import apiRoutes from './api-resources/api-resources.routes';
import uiRoutes from './ui-resources/ui-resources.routes';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';

describe('System resource CRUD routes', () => {
  it('binds every mounted module/resource/API/UI CRUD page to the existing guard and keys', () => {
    for (const [routes, key] of [[moduleRoutes, 'system.modules'], [resourceRoutes, 'system.resources'],
      [apiRoutes, 'system.api-resources'], [uiRoutes, 'system.ui-resources']] as const) {
      const pages = routes.filter(route => route.loadComponent);
      expect(pages.length).toBe(3);
      for (const [index, page] of pages.entries()) {
        expect(page.canActivate).toContain(systemUiAccessGuard);
        expect(page.data?.['uiKeys']).toEqual([key + ['', '.create', '.edit'][index]]);
        if (key === 'system.api-resources' || key === 'system.ui-resources') {
          expect(page.data?.['resourceUiKeys']).toEqual(index === 0 ?
            ['system.resources', key + '.resource-list'] :
            ['system.resources', key + '.resource-list', key + '.resource-' + (index === 1 ? 'create' : 'edit')]);
        }
      }
    }
  });
});
