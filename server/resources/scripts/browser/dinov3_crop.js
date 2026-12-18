import { $, notice } from './dinov3.js';
import { regionText } from './dinov3_labels.js';

const clamp = value => Math.min(1, Math.max(0, value));

export class CropEditor {
  constructor(app) {
    this.app = app;
    this.dialog = $('#crop-dialog');
    this.stage = $('#crop-stage');
    this.image = $('#crop-image');
    this.group = $('#crop-group');
    this.group.onchange = () => this.selectGroup();
    this.image.onload = () => {
      // 参考图在可用空间内等比放大，覆盖层始终和实际像素边界一致。
      this.stage.style.width = Math.min(300, 58 * this.image.naturalWidth / this.image.naturalHeight) + 'vh';
      this.draw();
    };
    this.image.onerror = () => {
      if (this.dialog.open) $('#crop-error').textContent = '参考图加载失败，请重新选择。';
    };
    this.stage.onpointerdown = event => {
      if (event.button !== 0 || this.start || !this.image.naturalWidth) return;
      this.stage.setPointerCapture(event.pointerId);
      this.start = { ...this.point(event), id: event.pointerId, previous: this.region };
    };
    this.stage.onpointermove = event => this.drag(event);
    this.stage.onpointerup = event => this.drag(event, true);
    this.stage.onlostpointercapture = () => {
      if (!this.start) return;
      this.region = this.start.previous;
      this.start = null;
      this.draw();
    };
    $('#crop-source').onclick = () => this.fromSource();
    $('#crop-reset').onclick = () => { this.region = null; this.draw(); };
    $('#crop-save').onclick = () => this.save();
    $('#crop-close').onclick = () => this.dialog.close();
    this.dialog.onclose = () => {
      this.start = this.draft = null;
      this.image.removeAttribute('src');
    };
  }

  async fromSource(draft) {
    try {
      const source = this.app.source;
      const image = await source.frame(Math.max(0, source.captures.length - 1));
      this.open('data:image/jpeg;base64,' + image, draft);
    } catch (error) {
      if (draft) $('#setting-error').textContent = '请先在「采集与训练」导入截图，或在共享窗口时直接点击「框选分组区域」。';
      else notice(error.message, true);
    }
  }

  open(url, draft) {
    this.draft = draft;
    this.stage.style.removeProperty('width');
    this.image.src = url;
    $('#crop-target').hidden = Boolean(draft);
    $('#crop-save').textContent = draft ? '使用此区域' : '保存区域';
    if (draft) {
      this.region = draft.region;
      $('#setting-error').textContent = '';
    } else {
      const previous = this.group.value;
      this.groups = this.app.catalog.groups;
      this.group.replaceChildren(...this.groups.map(group => new Option(group.name, group.name)),
        new Option('＋ 新建分组', ''));
      if (this.groups.some(group => group.name === previous)) this.group.value = previous;
      $('#crop-name').value = '';
      this.selectGroup();
    }
    if (!this.dialog.open) this.dialog.showModal();
    this.draw();
  }

  selectGroup() {
    this.target = this.groups.find(group => group.name === this.group.value);
    $('#crop-name').hidden = Boolean(this.target);
    this.region = this.target?.region ?? null;
    this.draw();
  }

  point(event) {
    const box = this.image.getBoundingClientRect();
    return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) };
  }

  drag(event, finish = false) {
    if (!this.start || this.start.id !== event.pointerId) return;
    const { x, y } = this.point(event);
    const start = this.start;
    this.region = { x: Math.min(start.x, x), y: Math.min(start.y, y),
      width: Math.abs(start.x - x), height: Math.abs(start.y - y) };
    if (finish) {
      this.start = null;
      if (this.region.width * this.image.naturalWidth < 1 || this.region.height * this.image.naturalHeight < 1) {
        this.region = start.previous;
        this.draw();
        $('#crop-error').textContent = '请按住并拖动，框选至少一个像素。';
        return;
      }
      if (this.region.width === 1 && this.region.height === 1) this.region = null;
    }
    this.draw();
  }

  draw() {
    const box = $('#crop-box');
    const r = this.region;
    box.hidden = !r;
    if (r) Object.assign(box.style, {
      left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.width * 100 + '%', height: r.height * 100 + '%',
    });
    $('#crop-info').textContent = regionText(r);
    $('#crop-error').textContent = '';
  }

  async save() {
    if (this.start || this.app.pending) return;
    if (this.draft) {
      this.draft.update(this.region);
      this.dialog.close();
      return;
    }
    const name = this.target?.name ?? $('#crop-name').value.trim();
    if (!name) {
      $('#crop-error').textContent = '请填写分组名称。';
      return;
    }
    const ok = await this.app.action({ action: 'group', name, previous: this.target?.name,
      exclusive: this.target?.exclusive ?? false, region: this.region });
    if (!ok) {
      $('#crop-error').textContent = $('#notice').textContent;
      return;
    }
    this.dialog.close();
    notice('「' + name + '」已保存 · ' + regionText(this.region) + (this.target ? '' : '。请在标签管理中为新分组添加标签。'));
  }
}
