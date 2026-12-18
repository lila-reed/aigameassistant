import { $, notice, read, resourceURL } from './dinov3.js';
import { element, groupOptions } from './dinov3_labels.js';

export class SampleLibrary {
  selected = new Set();
  items = [];
  offset = 0;
  version = -1;
  pages = 1;
  loading = false;

  constructor(app) {
    this.app = app;
    for (const id of ['group-filter', 'filter', 'split', 'mistakes', 'order', 'page-size']) {
      $('#' + id).onchange = () => {
        if (id === 'group-filter') this.labelOptions();
        if (id === 'mistakes') this.setFocus();
        if (id !== 'page-size' && id !== 'order') this.selected.clear();
        this.goto(0);
      };
    }
    $('#reset').onclick = () => this.filter();
    $('#error-focus').onclick = () => this.filter('', true);
    $('#unselect').onclick = () => { this.selected.clear(); this.controls(); };
    $('#page-check').onchange = event => this.select(this.items.map(row => row.id), event.target.checked);
    $('#operation').onchange = () => this.controls();
    $('#apply').onclick = () => this.apply();
    const turnPage = async offset => {
      await this.goto(offset);
      $('[data-view="samples"] .batch-bar').scrollIntoView?.({ block: 'start' });
    };
    $('#prev').onclick = () => turnPage(this.offset - this.limit);
    $('#next').onclick = () => turnPage(this.offset + this.limit);
    $('#page-form').onsubmit = event => {
      event.preventDefault();
      void turnPage((Number($('#page').value) - 1) * this.limit);
    };
  }

  get limit() { return Number($('#page-size').value); }

  labelOptions() {
    const filter = $('#filter');
    const current = filter.value;
    const group = $('#group-filter').value;
    const labels = this.app.catalog.labels.filter(row => !group || row.category === group.trim());
    filter.replaceChildren(new Option('全部标签', ''), ...labels.map(row =>
      new Option(row.display + '（' + row.count + '）', row.name)));
    if (labels.some(row => row.name === current)) filter.value = current;
  }

  setFocus(errorLabel, errorType) {
    this.focus = errorLabel && { errorLabel, errorType };
    $('#error-focus').hidden = !this.focus;
    $('#error-focus').textContent = this.focus ? (errorType === 'fp' ? '误报' : '漏判') + '「' + this.app.describe(errorLabel) + '」 ×' : '';
  }

  filter(label = '', mistakes = false, errorType) {
    this.setFocus(errorType ? label : undefined, errorType);
    $('#group-filter').value = $('#split').value = '';
    $('#order').value = 'new';
    $('#mistakes').value = mistakes ? '1' : '';
    this.labelOptions();
    $('#filter').value = errorType ? '' : label;
    this.selected.clear();
    this.goto(0);
    if (location.hash !== '#samples') location.hash = 'samples';
  }

  select(ids, checked) {
    const added = ids.filter(id => !this.selected.has(id));
    if (checked && this.selected.size + added.length > this.app.state.maxBatch) {
      notice('一次最多选择 ' + this.app.state.maxBatch + ' 张样本。请分批操作。', true);
    } else {
      for (const id of ids) {
        if (checked) this.selected.add(id);
        else this.selected.delete(id);
      }
    }
    this.controls();
  }

  controls() {
    const { state, pending } = this.app;
    const busy = pending || this.loading || ['connecting', 'offline', 'training'].includes(state.phase);
    const n = this.selected.size;
    const page = Math.floor(this.offset / this.limit) + 1;
    $('#prev').disabled = this.loading || page <= 1;
    $('#next').disabled = this.loading || page >= this.pages;
    $('#gallery').inert = busy;
    $('#page-check').disabled = busy || !this.items.length;
    const checked = this.items.filter(row => this.selected.has(row.id)).length;
    $('#page-check').checked = checked > 0 && checked === this.items.length;
    $('#page-check').indeterminate = checked > 0 && checked < this.items.length;
    for (const input of $('#gallery').querySelectorAll('input')) {
      input.checked = this.selected.has(input.value);
      input.closest('.sample-card').classList.toggle('picked', input.checked);
    }
    $('#picked').textContent = n ? '已选 ' + n + ' 张' : '可跨页选择，切换筛选条件会清空选择';
    $('#bulk').hidden = $('#unselect').hidden = !n;
    $('#bulk').inert = busy;
    const operation = $('#operation').value;
    $('#batch-label').hidden = !['add', 'remove'].includes(operation);
    $('#apply').className = operation === 'delete' ? 'danger' : 'primary';
    $('#apply').textContent = operation === 'delete' ? '移除 ' + n + ' 张' : '应用';
    $('#apply').disabled = busy || !n;
  }

  async apply() {
    const operation = $('#operation').value;
    const ids = [...this.selected];
    const label = $('#batch-label').hidden ? undefined : $('#batch-label').value.trim();
    if (label !== undefined && !this.app.catalog.labels.some(row => row.name === label)) {
      notice('请先选择已创建的标签。', true);
      $('#batch-label').focus();
      return;
    }
    if (operation === 'delete' && !confirm('从当前分类器移除选中的 ' + ids.length + ' 张样本及标注？共享图库会保留原图。')) return;
    if (await this.app.action({ action: 'batch', ids, operation, label, revision: this.version })) {
      this.selected.clear();
      this.controls();
      const changed = this.app.state.changed;
      notice(changed ? '已' + (operation === 'delete' ? '移除 ' : '更新 ') + changed + ' 张样本，请重新训练分类器。'
        : '选中样本已符合条件，没有修改。');
    }
  }

  refresh() {
    const { state, catalog } = this.app;
    if (this.version !== catalog.revision) {
      this.version = catalog.revision;
      this.selected.clear();
      groupOptions($('#group-filter'), catalog.groups);
      this.labelOptions();
    }
    $('#library-summary').textContent = '训练集 ' + (state.total - state.validation) + ' 张 · 验证集 ' + state.validation +
      ' 张 · 已提取特征 ' + state.cached + ' 份';
    if (this.pageVersion !== this.version && !this.loading) this.goto(this.offset);
    else this.controls();
  }

  async goto(offset) {
    this.offset = Math.max(0, offset);
    if ($('[data-view="samples"]').hidden || this.version < 0) {
      this.pageVersion = undefined;
      return;
    }
    this.request?.abort();
    const request = this.request = new AbortController();
    const params = new URLSearchParams({ offset: this.offset, limit: this.limit, order: $('#order').value });
    if ($('#filter').value) params.set('label', $('#filter').value);
    else if ($('#group-filter').value) params.set('category', $('#group-filter').value.trim());
    if (this.focus) {
      params.set('errorLabel', this.focus.errorLabel);
      params.set('errorType', this.focus.errorType);
    }
    for (const id of ['split', 'mistakes']) if ($('#' + id).value) params.set(id, $('#' + id).value);
    this.loading = true;
    this.controls();
    $('#gallery').setAttribute('aria-busy', 'true');
    try {
      const data = await read('samples?' + params, request.signal);
      if (this.request !== request) return;
      if (data.revision !== this.app.state.revision) {
        this.pageVersion = undefined;
        void this.app.refresh();
        return;
      }
      this.pageVersion = data.revision;
      this.offset = data.offset;
      this.items = data.samples;
      this.pages = Math.max(1, Math.ceil(data.total / data.limit));
      $('#pages').textContent = '/ ' + this.pages;
      $('#page').max = this.pages;
      $('#page').value = Math.floor(data.offset / data.limit) + 1;
      $('#count').textContent = data.total + (data.total !== this.app.state.total ? ' / ' + this.app.state.total : '');
      $('#empty-list').hidden = Boolean(data.total);
      $('#empty-list').textContent = $('#mistakes').value && !this.app.state.trained?.hasReport
        ? '当前没有评估记录，重新训练后可查看错例。'
        : this.app.state.total ? '没有符合筛选条件的样本。' : '还没有样本，先在采集与训练页加入截图。';
      $('#gallery').replaceChildren(...this.items.map(row => this.card(row)));
    } catch (error) {
      if (!request.signal.aborted) {
        this.items = [];
        this.pageVersion = undefined;
        $('#gallery').replaceChildren();
        notice('读取样本失败。' + error.message, true);
      }
    } finally {
      if (request === this.request) {
        this.loading = false;
        $('#gallery').removeAttribute('aria-busy');
        this.controls();
      }
    }
  }

  card(sample) {
    const card = element('div', undefined, 'sample-card');
    const caption = this.app.caption(sample.labels);
    const pick = element('input');
    pick.type = 'checkbox';
    pick.value = sample.id;
    pick.setAttribute('aria-label', '选择「' + caption + '」样本');
    pick.onchange = () => this.select([sample.id], pick.checked);
    const button = element('button', undefined, 'sample');
    button.title = '编辑「' + caption + '」样本';
    const img = element('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = resourceURL('/samples/' + sample.id);
    button.append(img, element('span', caption));
    if (sample.predicted !== undefined) {
      const review = element('small', '预测为 ' + (this.app.caption(sample.predicted.split('\n')) || '未知'));
      button.title += ' · ' + review.textContent;
      button.append(review);
    }
    button.onclick = () => this.app.edit(sample);
    card.append(button, pick);
    if (sample.validation) card.append(element('span', '验证', 'validation-badge'));
    return card;
  }
}

function percent(value) {
  return value == null ? '—' : (value * 100).toFixed(1) + '%';
}

const descriptions = {
  validation: '独立验证集 · 所有验证样本均未参与拟合。',
  holdout: '自动留出 · 从训练集确定性抽取约五分之一作为候选，单独拟合评估用的分类器。保存的分类器使用全部训练样本。',
  leaveOut: '留一评估 · 预测每一张候选图时，先从其所属的标签中心扣除它的特征。',
};

export class Assessment {
  constructor(app, library) {
    this.app = app;
    this.library = library;
    $('#review-errors').onclick = () => library.filter('', true);
    $('#metric-search').oninput = $('#metric-order').onchange = () => this.table();
    $('#download-metrics').onclick = () => {
      const { trainedAt, durationMs } = this.app.state.trained;
      const result = { profile: this.app.state.profile, trainedAt, durationMs, ...this.report };
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const link = element('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'dinov3_metrics.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
  }

  async refresh() {
    const { trained, revision } = this.app.state;
    $('#export').hidden = !trained;
    if (this.version === revision) return;
    this.version = revision;
    this.report = null;
    $('#report-meta').textContent = trained
      ? (trained.method === 'linear' ? '线性判别' : '余弦中心') + ' · ' + (trained.multi ? '多标签' : '单标签') +
        ' · ' + new Date(trained.trainedAt).toLocaleString('zh-CN', { hour12: false }) + ' · 耗时 ' + trained.durationMs + ' ms'
      : '尚无可用分类器';
    $('#report').hidden = true;
    $('#report-empty').hidden = false;
    $('#report-empty').textContent = !trained ? '在「采集与训练」中为至少两个标签添加训练样本并完成训练。'
      : !trained.hasReport ? '当前分类器可以继续识别。请重新训练，以当前分组和阈值生成新评估。'
        : '正在读取评估…';
    if (!trained?.hasReport) return;
    try {
      const report = await read('report');
      if (revision !== this.app.state.revision || revision !== this.version) return;
      if (!report) {
        this.version = undefined;
        void this.app.refresh();
        return;
      }
      this.report = report;
      this.draw(report);
    } catch (error) {
      this.version = undefined;
      $('#report-empty').textContent = '读取评估失败。' + error.message;
    }
  }

  draw(report) {
    $('#report').hidden = false;
    $('#report-empty').hidden = true;
    const { total, exact, exactRate, micro, macroF1, trainCount, mode, candidates, reviewed, reused,
      rebuilt, defaultThreshold, fallbackLabels } = report;
    const measures = [
      ['完全匹配率', exactRate, exact + ' / ' + total + ' 张'],
      ['精确率', micro.precision, '预测标签中正确的比例'],
      ['召回率', micro.recall, '真实标签中命中的比例'],
      ['微平均 F1', micro.f1, '汇总所有标签计算'],
      ['宏平均 F1', macroF1, '各有正例的标签等权'],
    ];
    $('#measures').replaceChildren(...measures.map(([name, value, description]) => {
      const box = element('div');
      box.append(element('dt', name), element('dd', percent(value)), element('small', description));
      return box;
    }));
    $('#method-description').textContent = descriptions[mode] + '训练 ' + trainCount + ' 张 · 本次评估 ' + total + ' 张' +
      (mode !== 'validation' ? '（候选 ' + candidates + ' 张，跳过 ' + (candidates - total) + ' 张以保留每个标签的训练正例）' : '') +
      ' · 默认阈值 ' + defaultThreshold.toFixed(2) + ' · ' + (rebuilt ? '全量重算' : '增量训练') + '，复用 ' + reused + ' 份特征。';
    const notes = [];
    if (!total) notes.push('没有足够的可评估样本，请为每个标签补充不同截图，或指定独立验证集。');
    if (mode !== 'validation' && total) notes.push('建议把另一次游戏过程中采集的截图放进验证集，避免相邻帧高估效果。');
    if (fallbackLabels.length) notes.push(fallbackLabels.length + ' 个标签缺少负例，使用余弦中心。请补充不含这些标签的画面。');
    const unseen = this.app.catalog.labels.filter(row => row.count > 0 && row.count === row.validation);
    if (unseen.length) notes.push(unseen.length + ' 个标签只有验证样本，分类器还无法识别。');
    if (total - exact > reviewed) notes.push('共 ' + (total - exact) + ' 张错例，保留前 ' + reviewed + ' 张供复核。');
    $('#report-note').textContent = notes.join(' ');
    $('#report-note').hidden = !notes.length;
    $('#review-errors').disabled = !reviewed;
    $('#review-errors').textContent = '查看错例（' + reviewed + '）';
    this.table();
  }

  table() {
    if (!this.report) return;
    const order = $('#metric-order').value;
    const query = $('#metric-search').value.trim().toLocaleLowerCase();
    const fallback = new Set(this.report.fallbackLabels);
    const rows = this.report.perLabel.filter(row => this.app.describe(row.label).toLocaleLowerCase().includes(query));
    rows.sort((a, b) => order === 'name' ? this.app.describe(a.label).localeCompare(this.app.describe(b.label), 'zh-CN')
      : order === 'f1' ? (a.f1 ?? 2) - (b.f1 ?? 2)
      : order === 'training' ? a.training - b.training : b[order] - a[order]);
    $('#metric-count').textContent = rows.length + ' / ' + this.report.perLabel.length + ' 个标签';
    const body = $('#metric-rows');
    body.replaceChildren();
    const draw = (start = 0) => {
      const fragment = document.createDocumentFragment();
      for (const row of rows.slice(start, start + 100)) {
        const tr = element('tr');
        const link = element('button', this.app.describe(row.label), 'text');
        link.title = '查看「' + this.app.describe(row.label) + '」的样本';
        link.onclick = () => this.library.filter(row.label);
        const cell = tr.insertCell();
        cell.append(link);
        if (fallback.has(row.label)) cell.append(element('span', '余弦', 'badge'));
        if (row.training === 0) cell.append(element('span', '未训练', 'badge'));
        tr.insertCell().textContent = row.training;
        tr.insertCell().textContent = row.support;
        tr.insertCell().textContent = row.tp;
        for (const type of ['fp', 'fn']) {
          const cell = tr.insertCell();
          if (!row[type]) cell.textContent = '0';
          else {
            const view = element('button', row[type], 'text');
            view.title = '查看「' + this.app.describe(row.label) + '」的' + (type === 'fp' ? '误报' : '漏判');
            view.onclick = () => this.library.filter(row.label, true, type);
            cell.append(view);
          }
        }
        tr.insertCell().textContent = percent(row.precision);
        tr.insertCell().textContent = percent(row.recall);
        const f1 = tr.insertCell();
        f1.textContent = percent(row.f1);
        if (row.f1 != null) {
          const meter = element('meter');
          meter.value = row.f1;
          meter.setAttribute('aria-label', this.app.describe(row.label) + ' 的 F1');
          f1.append(meter);
        }
        tr.insertCell().textContent = row.threshold == null ? '默认' : row.threshold.toFixed(2);
        fragment.append(tr);
      }
      if (rows.length > start + 100) {
        const end = element('tr');
        const more = element('button', '继续显示');
        more.onclick = () => { end.remove(); draw(start + 100); };
        const cell = end.insertCell();
        cell.colSpan = 10;
        cell.append(more);
        fragment.append(end);
      }
      body.append(fragment);
    };
    draw();
  }
}
