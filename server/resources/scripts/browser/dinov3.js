import { LabelPicker } from './dinov3_labels.js';

export const $ = selector => document.querySelector(selector);

const profile = new URLSearchParams(location.search).get('profile') ?? '1';
export function resourceURL(path) {
  return '/api/dinov3' + path + (path.includes('?') ? '&' : '?') + 'profile=' + encodeURIComponent(profile);
}

export function notice(message = '', error = false) {
  $('#notice').textContent = message;
  $('#notice').classList.toggle('error', error);
}

export function read(resource, signal) {
  return api(undefined, signal, '/' + resource);
}

export async function api(data, signal, path = '?brief=1') {
  const options = data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {};
  const response = await fetch(resourceURL(path), { ...options, signal, credentials: 'omit' });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || '请求失败，请重试。');
    error.status = response.status;
    throw error;
  }
  return result;
}

const phases = {
  connecting: '连接中', offline: '连接失败', starting: '启动中', stopped: '未启动',
  ready: '已就绪', training: '训练中', stopping: '停止中', error: '启动异常',
};

function prepareWorkspace() {
  for (const link of document.querySelectorAll('a[href^="/html/dinov3_"]')) {
    link.search = '?profile=' + encodeURIComponent(profile);
  }
  if ($('#export')) $('#export').href = resourceURL('/export');
  $('.heading').insertAdjacentHTML('afterend', `
    <div class="actions profile-bar">
      <label for="profile">分类器</label><select id="profile" disabled></select>
      <button id="rename-profile" class="text" disabled>重命名</button>
      <button id="create-profile" disabled>＋ 新建分类器</button>
      <span class="subtle">各自保存标签、样本和训练结果，共用原图库。</span>
    </div>
    <dialog id="profile-dialog" aria-labelledby="profile-title">
      <form id="profile-form" autocomplete="off">
        <h2 id="profile-title"></h2>
        <label class="field">分类器名称<input id="profile-name" required maxlength="64" placeholder="例如 队伍头像"></label>
        <p class="error" id="profile-error" role="alert"></p>
        <div class="row"><button type="button" id="profile-dismiss">取消</button><button class="primary">保存</button></div>
      </form>
    </dialog>`);
  $('#runtime').innerHTML = `
    <div class="model">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round">
        <rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/>
        <path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>
      </svg>
      <div><b>DINOv3 ViT-S/16</b><small>CPU · 2 线程</small></div>
    </div>
    <span id="phase" role="status">连接中</span><button id="power" disabled>启动模型</button>`;

  $('#source').innerHTML = `
    <div class="row source-toolbar">
      <h2>画面来源</h2>
      <input type="file" id="file" hidden accept="image/png,image/jpeg,image/webp">
      <button id="pick">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 5-4 4 3 3-4 5 5"/></svg>
        导入截图
      </button>
      <button id="share">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>
        <span>共享窗口</span>
      </button>
    </div>
    <div id="preview">
      <button class="drop" id="empty-preview" aria-label="选择截图">
        <svg viewBox="0 0 128 96" width="124" fill="none" aria-hidden="true">
          <path d="M17 28v-9q0-5 5-5h10m64 0h10q5 0 5 5v9m0 40v9q0 5-5 5H96m-64 0H22q-5 0-5-5v-9" stroke="#6aa799" stroke-width="2.5" stroke-linecap="round"/>
          <rect x="30" y="25" width="68" height="46" rx="6" fill="#fff" stroke="#83b6a9" stroke-width="2"/>
          <circle cx="49" cy="40" r="6" fill="#edc980"/>
          <path d="m31 59 17-11 17 10 15-12 17 13v6q0 5-5 5H36q-5 0-5-5Z" fill="#bbdfd4"/>
          <path d="m31 64 19-10 11 6 18-16 18 12" stroke="#459580" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="96" cy="69" r="13" fill="#116b59"/><path d="M96 75V63m-5 5 5-5 5 5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <b>拖入截图，或点击选择</b>
        <small>支持粘贴图片 · JPG / PNG / WebP</small>
      </button>
      <img id="still" alt="待处理画面" hidden>
      <video id="video" muted playsinline hidden></video>
    </div>`;
}

/** 先在本页等比缩小，只有手动加入或发起识别时才把 JPEG 送至本机服务。 */
function snapshot(source) {
  const width = source.videoWidth || source.width;
  const height = source.videoHeight || source.height;
  if (!width || !height) throw new Error('画面尚未就绪，请稍后重试。');
  const scale = Math.min(1, 960 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  if (Math.min(canvas.width, canvas.height) < 20) throw new Error('截图过小或比例过长，请更换截图。');
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
}

async function readImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 32 * 1024 * 1024) {
    throw new Error('请选择不超过 32 MB 的 JPG、PNG 或 WebP 截图。');
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('无法读取截图，请更换文件。'); });
  try { return snapshot(bitmap); }
  finally { bitmap.close(); }
}

class FrameSource {
  files = [];
  captures = [];
  live = false;
  sharing = false;
  version = 0;
  locked = false;

  constructor(multiple, changed) {
    this.changed = changed;
    const input = $('#file');
    input.multiple = multiple;
    $('#pick').onclick = $('#empty-preview').onclick = () => input.click();
    input.onchange = () => {
      void this.choose([...input.files]);
      input.value = '';
    };
    $('#clear').onclick = () => this.clear();
    $('#share').onclick = () => this.live ? this.clear() : this.share();
    if (!navigator.mediaDevices?.getDisplayMedia) {
      $('#share').disabled = true;
      $('#share').title = '当前浏览器不支持窗口共享，请使用最新的 Chrome 或 Edge。';
    }
    const drop = $('#preview');
    drop.ondragover = event => {
      event.preventDefault();
      if (!this.locked) drop.classList.add('over');
    };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = event => {
      event.preventDefault();
      drop.classList.remove('over');
      void this.choose([...event.dataTransfer.files]);
    };
    document.addEventListener('paste', event => {
      if (document.querySelector('dialog[open]') || drop.closest('[hidden]') || !event.clipboardData.files.length) return;
      event.preventDefault();
      void this.choose([...event.clipboardData.files]);
    });
    window.addEventListener('pagehide', () => this.clear());
    this.display();
  }

  get count() {
    return this.live ? 1 : this.captures.length || this.files.length;
  }

  async frame(index = 0) {
    if (this.live) return snapshot($('#video'));
    if (this.captures.length) return this.captures[index];
    if (!this.files.length) throw new Error('请先导入截图或共享窗口。');
    return index === 0 ? this.first : readImage(this.files[index]);
  }

  showCaptures(images) {
    this.version++;
    this.release();
    this.captures = images;
    if (images.length) $('#still').src = 'data:image/jpeg;base64,' + images.at(-1);
    this.display();
    this.changed();
  }

  /** 中途停止或单张失败时保留未入库的预览，续传无需重发已成功的图片。 */
  async discardImported(done) {
    if (!done.size || this.live) return true;
    if (done.size === this.count) {
      this.clear();
      return true;
    }
    const pending = (_, index) => !done.has(index);
    if (this.captures.length) {
      this.showCaptures(this.captures.filter(pending));
      return true;
    }
    const version = this.version;
    const files = this.files.filter(pending);
    const first = done.has(0) ? await readImage(files[0]).catch(() => null) : this.first;
    if (!first || version !== this.version) return false;
    this.version++;
    this.files = files;
    this.first = first;
    $('#still').src = 'data:image/jpeg;base64,' + first;
    this.display();
    this.changed();
    return true;
  }

  async choose(files) {
    if (this.locked || !files.length) return;
    if ((!$('#file').multiple && files.length > 1) || files.length > 1000) {
      notice($('#file').multiple ? '每次最多导入 1,000 张截图。' : '测试时请一次选择一张截图。', true);
      return;
    }
    const version = ++this.version;
    try {
      const first = await readImage(files[0]);
      if (version !== this.version || this.locked) return;
      this.release();
      this.files = files;
      this.first = first;
      $('#still').src = 'data:image/jpeg;base64,' + first;
      notice();
      this.display();
      this.changed();
    } catch (error) { notice(error.message, true); }
  }

  async share() {
    if (this.sharing) return;
    const version = ++this.version;
    let stream;
    this.sharing = true;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 10 }, width: { ideal: 1280 } }, audio: false,
      });
      if (version !== this.version || this.locked) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      this.release();
      this.sharing = true;
      const video = $('#video');
      video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => { if (video.srcObject === stream) this.clear(); };
      await video.play();
      if (video.srcObject !== stream) return;
      this.live = true;
      notice();
      this.display();
      this.changed();
    } catch (error) {
      if (stream && $('#video').srcObject === stream) this.clear();
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        notice('无法读取所选窗口，请检查浏览器共享权限或改用截图。', true);
      }
    } finally {
      if (this.version === version) this.sharing = false;
    }
  }

  release() {
    for (const track of $('#video').srcObject?.getTracks() || []) track.stop();
    $('#video').srcObject = null;
    this.files = [];
    this.captures = [];
    this.first = null;
    this.live = false;
    this.sharing = false;
    $('#still').removeAttribute('src');
  }

  clear() {
    this.version++;
    this.release();
    this.display();
    this.changed();
  }

  display() {
    $('#empty-preview').hidden = Boolean(this.count);
    $('#still').hidden = !this.files.length && !this.captures.length;
    $('#video').hidden = !this.live;
    $('#share span').textContent = this.live ? '结束共享' : '共享窗口';
    $('#share').classList.toggle('danger', this.live);
    $('#clear').hidden = !this.files.length && !this.captures.length;
    $('#source-name').textContent = this.live ? '正在共享所选窗口 · 不采集声音'
      : this.captures.length ? '已暂存 ' + this.count + ' 帧，点击缩略图移除。标注后再加入样本库。'
      : this.files.length ? this.files[0].name + (this.files.length > 1 ? ' 等 ' + this.count + ' 张' : '')
        : $('#file').multiple ? '每次可导入最多 1,000 张同组标签的截图，或共享窗口手动取帧。' : '可用截图重复测速，或共享窗口连续识别。';
  }

  lock(value) {
    this.locked = value;
    $('#pick').disabled = $('#clear').disabled = $('#empty-preview').disabled = value;
    $('#share').disabled = value || !navigator.mediaDevices?.getDisplayMedia;
  }
}

/** 两个页面共享本机进程和样本库。避免慢轮询结果覆盖较新的用户操作。 */
export class Studio {
  state = { phase: 'connecting', total: 0, validation: 0, cached: 0, trained: null };
  catalog = { labels: [], groups: [], revision: -1 };
  labels = [];
  revision = 0;
  pending = false;

  constructor({ multiple = false, render, sourceChanged }) {
    prepareWorkspace();
    this.renderPage = render;
    const switchProfile = id => {
      const url = new URL(location.href);
      url.searchParams.set('profile', id);
      location.assign(url.href);
    };
    $('#profile').onchange = event => switchProfile(event.target.value);
    const dialog = $('#profile-dialog');
    const name = $('#profile-name');
    const open = create => {
      $('#profile-title').textContent = create ? '新建分类器' : '重命名分类器';
      $('#profile-error').textContent = '';
      name.value = create ? '' : this.state.profile.name;
      dialog.showModal();
      name.select();
      $('#profile-form').onsubmit = async event => {
        event.preventDefault();
        if (this.pending) return;
        if (await this.action({ action: create ? 'createProfile' : 'renameProfile', name: name.value.trim() })) {
          dialog.close();
          if (create) switchProfile(this.state.created);
        } else $('#profile-error').textContent = $('#notice').textContent;
      };
    };
    $('#rename-profile').onclick = () => open(false);
    $('#create-profile').onclick = () => open(true);
    $('#profile-dismiss').onclick = () => dialog.close();
    this.source = new FrameSource(multiple, () => {
      sourceChanged?.();
      this.render();
    });
    $('#power').onclick = async () => {
      const start = ['stopped', 'error'].includes(this.state.phase);
      if (!start && (this.source.live || this.source.sharing)) this.source.clear();
      await this.action({ action: start ? 'start' : 'stop' });
    };
    $('#close').onclick = () => $('#editor').close();
    $('#editor').onclose = () => {
      this.editing = null;
      $('#sample-image').removeAttribute('src');
    };
    $('#editor').oncancel = event => { if (this.pending) event.preventDefault(); };
    const input = $('#new-label');
    this.editor = new LabelPicker(input, $('#edit-labels'), $('#edit-chosen'), () => {
      $('#include-label').disabled = this.pending || !input.value.trim();
    });
    $('#include-label').onclick = () => {
      const key = this.editor.resolve(input.value.trim());
      $('#edit-error').textContent = key ? '' : '有多个同名标签，请在下方按分组选择。';
      if (key) this.editor.include(key);
    };
    input.onkeydown = event => {
      if (!event.isComposing && event.key === 'Enter') {
        event.preventDefault();
        $('#include-label').click();
      }
    };
    $('#edit').onsubmit = event => {
      event.preventDefault();
      void this.save([...this.editor.selected]);
    };
    if ($('#delete')) $('#delete').onclick = () => {
      if (confirm('从当前分类器移除此样本及标注？共享图库会保留原图。')) void this.save(null);
    };
    window.addEventListener('pageshow', event => { if (event.persisted) void this.refresh(); });
    window.addEventListener('pagehide', () => {
      $('#editor').close();
      clearTimeout(this.timer);
      this.revision++;
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void this.refresh();
    });
    void this.refresh();
  }

  describe(key) { return this.descriptions?.get(key) ?? key; }

  caption(keys) { return keys.map(key => this.describe(key)).join('、'); }

  get ready() {
    return this.state.phase === 'ready' && !this.pending;
  }

  render() {
    const { phase, installed, error } = this.state;
    const active = ['starting', 'ready', 'training', 'stopping'].includes(phase);
    const release = this.active && !active && (this.source.live || this.source.sharing);
    this.active = active;
    if (release) return this.source.clear();
    const other = this.state.trainingProfile && this.state.trainingProfile !== this.state.profile?.id;
    $('#profile').disabled = $('#rename-profile').disabled = $('#create-profile').disabled = this.pending || !this.state.profile;
    $('#phase').textContent = other ? '其他分类器训练中' : phases[phase];
    $('#phase').dataset.phase = phase;
    $('#power').disabled = Boolean(other) || this.pending || ['connecting', 'offline', 'stopping'].includes(phase) || (!active && installed === false);
    $('#power').textContent = active ? '停止模型' : '启动模型';
    $('#power').classList.toggle('primary', !active);
    $('#setup').hidden = installed !== false && phase !== 'error';
    if (this.state.windows === false) $('.python-download').href = 'https://www.python.org/downloads/';
    if (error) notice(error, true);
    this.renderPage(this.state);
  }

  async receive(state, revision = this.revision) {
    if (revision !== this.revision) return;
    const profiles = JSON.stringify(state.profiles);
    if (profiles !== this.profileVersion) {
      this.profileVersion = profiles;
      $('#profile').replaceChildren(...state.profiles.map(item => new Option(item.name, item.id)));
      $('#profile').value = String(state.profile.id);
    }
    if (this.catalog.revision !== state.revision) {
      const catalog = await read('catalog', AbortSignal.timeout(8000));
      if (revision !== this.revision) return;
      // 选择、过滤、批量操作使用内部标识。所有面向用户的名称均按分组显示。
      catalog.labels = catalog.labels.map(row => ({
        ...row, title: row.name, name: row.key ?? row.name, display: row.category ? row.category + ' / ' + row.name : row.name,
      }));
      this.descriptions = new Map(catalog.labels.map(row => [row.name, row.display]));
      this.catalog = catalog;
      this.labels = catalog.labels.filter(row => row.count > row.validation).map(row => row.name);
      const options = $('#batch-label');
      if (options) {
        const current = options.value;
        options.replaceChildren(new Option('选择标签', ''), ...catalog.labels.map(row => new Option(row.display, row.name)));
        if (this.descriptions.has(current)) options.value = current;
      }
    }
    if (this.state.error && !state.error) notice();
    this.state = state;
  }

  schedule() {
    clearTimeout(this.timer);
    const running = ['training', 'starting', 'stopping'].includes(this.state.phase);
    this.timer = setTimeout(() => this.refresh(), running ? 350 : 3000);
  }

  async refresh() {
    if (this.pending) return;
    const revision = ++this.revision;
    try {
      const state = await api(undefined, AbortSignal.timeout(8000));
      await this.receive(state, revision);
      if (revision !== this.revision) return;
    } catch (error) {
      if (revision !== this.revision) return;
      const message = error.status ? error.message : '本机服务连接失败，正在重试。';
      this.state = { ...this.state, phase: 'offline', error: message };
    }
    this.render();
    this.schedule();
  }

  async action(data) {
    if (this.pending) return false;
    this.revision++;
    this.pending = true;
    this.render();
    notice();
    try {
      await this.receive(await api(data));
      return true;
    } catch (error) {
      notice(error.message, true);
      return false;
    } finally {
      this.pending = false;
      this.render();
      this.schedule();
    }
  }

  edit({ id, labels = [], image, predicted }) {
    this.editing = { id, image, revision: this.state.revision };
    $('#edit-error').textContent = '';
    if ($('#review')) {
      $('#review').hidden = predicted === undefined;
      $('#review').textContent = '评估预测为「' + (this.caption(predicted?.split('\n') ?? []) || '未知') + '」。请核对标签，或补充不同场景的截图。';
    }
    $('#sample-image').src = id ? resourceURL('/samples/' + id) : 'data:image/jpeg;base64,' + image;
    $('#new-label').value = '';
    this.editor.update(this.catalog, labels);
    $('#editor').showModal();
    $('#new-label').focus();
  }

  async save(label) {
    if (this.pending || !this.editing) return;
    if (label?.length === 0) {
      $('#edit-error').textContent = '请输入画面标签。';
      return;
    }
    const { id, image, revision } = this.editing;
    const buttons = $('#editor').querySelectorAll('button');
    for (const button of buttons) button.disabled = true;
    this.pending = true;
    this.revision++;
    try {
      await this.receive(await api(id ? { action: 'edit', id, label, revision } : { action: 'sample', label, image }));
      $('#editor').close();
      notice(this.state.trained ? '标签已保存。' : '样本库已更新，请重新训练分类器。');
    } catch (error) {
      $('#edit-error').textContent = error.message;
    } finally {
      this.pending = false;
      this.render();
      for (const button of buttons) button.disabled = false;
      this.editor.onChange();
      this.schedule();
    }
  }
}
