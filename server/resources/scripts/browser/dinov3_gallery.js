import { $, notice, read, resourceURL } from './dinov3.js';
import { element, LabelPicker } from './dinov3_labels.js';

export class SharedGallery {
  selected = new Map();
  images = [];
  offset = 0;
  limit = 24;

  constructor(app, crop) {
    this.app = app;
    this.dialog = $('#assignment');
    this.picker = new LabelPicker($('#photo-search'), $('#photo-labels'), $('#photo-chosen'), () => {
      $('#photo-include').disabled = !$('#photo-search').value.trim() || this.app.pending;
      $('#assignment-save').disabled = !this.picker.selected.size || this.app.pending;
    });
    $('#photo-include').onclick = () => {
      const key = this.picker.resolve($('#photo-search').value.trim());
      $('#assignment-error').textContent = key ? '' : '有多个同名标签，请在下方按分组选择。';
      if (key) this.picker.include(key);
    };
    $('#photo-search').onkeydown = event => {
      if (!event.isComposing && event.key === 'Enter') {
        event.preventDefault();
        $('#photo-include').click();
      }
    };
    $('#photo-all').onchange = event => this.select(this.images.filter(row => !row.used), event.target.checked);
    $('#photo-clear').onclick = () => { this.selected.clear(); this.controls(); };
    $('#photo-prev').onclick = () => this.load(this.offset - this.limit);
    $('#photo-next').onclick = () => this.load(this.offset + this.limit);
    $('#unused').onchange = () => { this.selected.clear(); this.load(0); };
    $('#reload-photos').onclick = () => { this.selected.clear(); this.load(this.offset); };
    $('#photo-crop').onclick = () => crop.open(resourceURL('/gallery/' + this.selected.keys().next().value));
    $('#photo-delete').onclick = async () => {
      const ids = [...this.selected.keys()];
      if (!confirm('从共享图库永久删除这 ' + ids.length + ' 张未使用原图？此操作无法撤销。')) return;
      if (await app.action({ action: 'removePhotos', ids })) {
        this.selected.clear();
        await this.load(this.offset);
      }
    };
    $('#photo-assign').onclick = () => {
      this.revision = app.state.revision;
      $('#assignment-error').textContent = $('#photo-search').value = '';
      $('#assignment-summary').textContent = '将 ' + this.selected.size + ' 张图片加入「' + app.state.profile.name + '」。可多选标签。';
      this.picker.update(app.catalog, []);
      this.dialog.showModal();
    };
    $('#assignment-close').onclick = () => this.dialog.close();
    $('#assignment-save').onclick = async () => {
      const ids = [...this.selected.keys()];
      $('#assignment-save').disabled = true;
      const ok = await app.action({ action: 'assign', ids, label: [...this.picker.selected],
        validation: $('#photo-split').value === 'validation', revision: this.revision });
      if (!ok) {
        this.picker.onChange();
        $('#assignment-error').textContent = $('#notice').textContent;
        return;
      }
      this.dialog.close();
      this.selected.clear();
      notice('已将 ' + ids.length + ' 张图片加入当前分类器。');
      await this.load(this.offset);
    };
  }

  select(rows, checked) {
    const next = new Map(this.selected);
    for (const row of rows) {
      if (checked) next.set(row.id, row);
      else next.delete(row.id);
    }
    if (next.size > this.app.state.maxBatch) notice('最多同时选择 ' + this.app.state.maxBatch + ' 张图片。', true);
    else this.selected = next;
    this.controls();
  }

  controls() {
    const n = this.selected.size;
    const unused = this.images.filter(row => !row.used);
    const checked = unused.filter(row => this.selected.has(row.id)).length;
    const locked = this.loading || this.app.pending || ['connecting', 'training', 'offline'].includes(this.app.state.phase);
    $('#photos').inert = locked;
    $('#photo-all').disabled = locked || !unused.length;
    $('#photo-all').checked = Boolean(checked && checked === unused.length);
    $('#photo-all').indeterminate = Boolean(checked && checked < unused.length);
    $('#photo-picked').textContent = n ? '已选 ' + n + ' 张' : '可跨页选择';
    $('#photo-clear').hidden = !n;
    $('#photo-delete').hidden = !n || [...this.selected.values()].some(row => row.references);
    $('#photo-delete').disabled = locked;
    $('#photo-assign').disabled = locked || !n || [...this.selected.values()].some(row => row.used);
    $('#photo-crop').disabled = locked || n !== 1;
    $('#photo-assign').title = '只能加入当前分类器尚未使用的图片';
    $('#photo-prev').disabled = locked || !this.offset;
    $('#photo-next').disabled = locked || this.offset + this.limit >= this.total;
    for (const input of $('#photos').querySelectorAll('input')) {
      input.checked = this.selected.has(input.value);
      input.parentElement.classList.toggle('picked', input.checked);
    }
  }

  async load(offset) {
    this.request?.abort();
    const request = this.request = new AbortController();
    this.loading = true;
    this.controls();
    try {
      const params = new URLSearchParams({ limit: this.limit, offset });
      if ($('#unused').checked) params.set('unused', '1');
      const page = await read('gallery?' + params, request.signal);
      if (request !== this.request) return;
      this.offset = page.offset;
      this.images = page.images;
      this.total = page.total;
      for (const row of this.images) if (this.selected.has(row.id)) this.selected.set(row.id, row);
      $('#photo-count').textContent = page.total + ' 张';
      $('#photo-empty').hidden = Boolean(page.total);
      $('#photo-empty').textContent = $('#unused').checked ? '没有更多可加入的图片。' : '请先在「采集与训练」中导入截图并保存到图库或样本库。';
      $('#photo-page').textContent = Math.floor(page.offset / page.limit) + 1 + ' / ' + Math.max(1, Math.ceil(page.total / page.limit));
      $('#photos').replaceChildren(...page.images.map(row => {
        const card = element('div', undefined, 'sample-card');
        const button = element('button', undefined, 'sample');
        const img = element('img');
        img.src = resourceURL('/gallery/' + row.id);
        img.loading = 'lazy';
        img.alt = '图库图片';
        const usage = row.references ? row.references + ' 个分类器引用' : '尚未使用';
        button.append(img, element('span', (row.used ? '当前已用 · ' : '') + usage));
        const input = element('input');
        input.type = 'checkbox';
        input.value = row.id;
        input.setAttribute('aria-label', '选择图片，' + usage);
        input.onchange = () => this.select([row], input.checked);
        button.onclick = () => input.click();
        card.append(button, input);
        return card;
      }));
    } catch (error) {
      if (!request.signal.aborted) notice(error.message, true);
    } finally {
      if (request === this.request) {
        this.loading = false;
        this.controls();
      }
    }
  }
}
