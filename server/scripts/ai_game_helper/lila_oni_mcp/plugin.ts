import type { GamePlugin } from '../../platform/plugin_host.js';
import { ONI_API } from '../../../resources/scripts/common/oni_helper/oni_helper_protocol.js';

/** 延迟装载游戏代码与 SQLite 扩展，禁用时无需本机 MOD。 */
export const ONI_HELPER: GamePlugin = {
  id: 'oni_helper',
  title: '缺氧',
  description: '查看殖民地状态，与助手讨论工程方案，整理蓝图和训练文档。',
  page: '/html/oni_helper.html',
  artwork: '/image/oni/Headquarters.png',
  resources: [
    '/scripts/browser/oni_helper/', '/scripts/common/oni_helper/', '/image/oni/',
    '/config/oni_atlas.json', '/css/oni_helper.css', '/css/oni_blueprint.css',
  ],
  root: ONI_API.root,
  create() {
    const libraries = require('../../../../scripts/check_oni_mod_libs.cjs');
    libraries.printLibraryStatus(libraries.checkLibraries());
    const { OniHelper }: typeof import('./service.js') = require('./service.ts');
    return new OniHelper();
  },
};
