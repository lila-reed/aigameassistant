const $ = selector => document.querySelector(selector);

export function element(tag, text, kind) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (kind) node.className = kind;
  return node;
}

function button(text, title, click, kind = 'text') {
  const item = element('button', text, kind);
  item.type = 'button';
  item.title = title;
  item.setAttribute('aria-label', title);
  item.onclick = click;
  return item;
}

export function groupOptions(select, groups, all = true) {
  const current = select.value;
  select.replaceChildren(...(all ? [new Option('全部分组', '')] : []),
    new Option('未分组', all ? ' ' : ''), ...groups.map(group => new Option(group.name, group.name)));
  if ([...select.options].some(item => item.value === current)) select.value = current;
}

function groupLabels(catalog, search, category = '', sort = 'manual') {
  const query = search.trim().toLocaleLowerCase();
  const matches = text => text.toLocaleLowerCase().includes(query);
  const groups = new Map();
  for (const info of [...catalog.groups, { name: '', exclusive: false }]) {
    if (!category || category.trim() === info.name) groups.set(info.name, { ...info, labels: [] });
  }
  for (const row of catalog.labels) {
    const group = groups.get(row.category);
    if (group && (matches(group.name || '未分组') || matches(row.title))) group.labels.push(row);
  }
  const order = {
    name: (a, b) => a.title.localeCompare(b.title, 'zh-CN'),
    more: (a, b) => b.count - a.count, less: (a, b) => a.count - b.count,
    threshold: (a, b) => (a.threshold ?? -1) - (b.threshold ?? -1),
  }[sort];
  if (order) for (const group of groups.values()) group.labels.sort(order);
  return [...groups.values()].filter(group => group.labels.length || (group.name && matches(group.name)));
}

/** 大分组逐段显示。折叠的分组不创建标签按钮。 */
function portion(container, rows, size, make) {
  let offset = 0;
  function more() {
    const end = Math.min(rows.length, offset + size);
    const fragment = document.createDocumentFragment();
    while (offset < end) {
      fragment.append(make(rows[offset], offset));
      offset++;
    }
    if (offset < rows.length) {
      const load = button('再显示 ' + Math.min(size, rows.length - offset) + ' 个', '显示更多标签', () => {
        load.remove();
        more();
      });
      fragment.append(load);
    }
    container.append(fragment);
  }
  more();
}

function section(group, open, toggle, fill) {
  const details = element('details', undefined, 'label-group');
  const summary = element('summary');
  const title = element('span', group.name || '未分组', 'group-name');
  title.title = title.textContent;
  summary.append(title, element('span', String(group.labels.length), 'group-count'));
  if (group.region) {
    const badge = element('span', '局部', 'badge');
    badge.title = regionText(group.region);
    summary.append(badge);
  }
  if (group.exclusive) summary.append(element('span', '单选', 'badge'));
  const content = element('div');
  details.append(summary, content);
  details.open = open;
  if (open) fill(content);
  details.ontoggle = () => {
    if (details.open && !content.childElementCount) fill(content);
    toggle(details.open);
  };
  return details;
}

export class LabelPicker {
  selected = new Set();
  byName = new Map();
  single = new Set();
  expanded = new Map();
  catalog = { groups: [], labels: [] };

  constructor(input, root, chosen, onChange) {
    this.input = input;
    this.root = root;
    this.chosen = chosen;
    this.onChange = onChange;
    input.addEventListener('input', () => this.render());
  }

  update(catalog, names) {
    this.catalog = catalog;
    this.byName = new Map(catalog.labels.map(row => [row.name, row]));
    this.single = new Set(catalog.groups.filter(row => row.exclusive).map(row => row.name));
    this.selected = new Set();
    for (const name of names) this.select(name);
    this.render();
  }

  select(name) {
    const category = this.byName.get(name)?.category;
    if (this.single.has(category)) {
      for (const chosen of this.selected) if (this.byName.get(chosen)?.category === category) this.selected.delete(chosen);
    }
    this.selected.add(name);
  }

  resolve(title) {
    const matches = this.catalog.labels.filter(row => row.title === title);
    return matches.length > 1 ? null : matches[0]?.name ?? title;
  }

  include(name) {
    if (!name) return;
    this.select(name);
    this.input.value = '';
    this.render();
  }

  sync() {
    const selected = this.selected;
    this.chosen.replaceChildren(...[...selected].map(name => button((this.byName.get(name)?.display ?? name) + ' ×', '取消选择「' + (this.byName.get(name)?.display ?? name) + '」', () => {
      selected.delete(name);
      this.sync();
    }, 'selected-label')));
    this.chosen.hidden = !selected.size;
    for (const item of this.root.querySelectorAll('[data-label]')) {
      item.setAttribute('aria-pressed', String(selected.has(item.dataset.label)));
    }
    this.onChange();
  }

  render() {
    const groups = groupLabels(this.catalog, this.input.value).filter(item => item.labels.length);
    const query = Boolean(this.input.value.trim());
    const sections = groups.map((group, index) => section(group,
      query || (this.expanded.get(group.name) ?? index < 3),
      open => { if (!query) this.expanded.set(group.name, open); },
      container => {
        container.className = 'chips';
        portion(container, group.labels, 48, row => {
          const item = button(row.title, row.display + ' · ' + row.count + ' 张', () => {
            if (this.selected.has(row.name)) this.selected.delete(row.name);
            else this.select(row.name);
            this.sync();
          }, 'choice');
          item.dataset.label = row.name;
          item.setAttribute('aria-pressed', String(this.selected.has(row.name)));
          return item;
        });
      }));
    if (!sections.length) sections.push(element('p', query ? '无匹配标签，可添加为新标签。' : '还没有标签，输入名称后点击添加。', 'subtle'));
    this.root.replaceChildren(...sections);
    this.sync();
  }
}

export function regionText(region) {
  if (!region) return '使用整张画面';
  const pct = value => +(value * 100).toFixed(2) + '%';
  return '左 ' + pct(region.x) + ' · 上 ' + pct(region.y) + ' · 宽 ' + pct(region.width) + ' · 高 ' + pct(region.height);
}

export class LabelManager {
  expanded = new Map();
  version = -1;

  constructor(app, filterLibrary, crop) {
    this.crop = crop;
    this.app = app;
    this.filterLibrary = filterLibrary;
    this.dialog = $('#settings-dialog');
    $('#create-group').onclick = () => this.edit('group');
    $('#import-tags').onclick = () => this.edit('importLabels', null, $('#tag-filter').value.trim());
    $('#create-tag').onclick = () => this.edit('label', null, $('#tag-filter').value.trim());
    $('#tag-search').oninput = $('#tag-filter').onchange = $('#tag-sort').onchange = () => this.draw();
    $('#fold').onclick = () => {
      const open = $('#fold').textContent === '全部展开';
      for (const section of $('#tag-groups').children) section.open = open;
    };
    $('#dismiss').onclick = () => this.dialog.close();
    $('#settings-form').onsubmit = event => {
      event.preventDefault();
      void this.submit();
    };
    $('#remove-setting').onclick = () => this.remove();
    this.dialog.oncancel = event => { if (this.app.pending) event.preventDefault(); };
  }

  refresh() {
    if (this.version !== this.app.catalog.revision) {
      this.version = this.app.catalog.revision;
      groupOptions($('#tag-filter'), this.app.catalog.groups);
      this.draw();
    }
    const busy = this.app.pending || ['training', 'offline', 'connecting'].includes(this.app.state.phase);
    $('#import-tags').disabled = $('#create-group').disabled = $('#create-tag').disabled = busy;
    $('#tag-groups').inert = busy;
  }

  draw() {
    const { catalog, state } = this.app;
    const search = $('#tag-search').value;
    const sort = $('#tag-sort').value;
    const groups = groupLabels(catalog, search, $('#tag-filter').value, sort);
    const visible = groups.reduce((n, row) => n + row.labels.length, 0);
    $('#tag-summary').textContent = catalog.groups.length + ' 个分组 · 显示 ' + visible + ' / ' + catalog.labels.length +
      ' 个标签 · 上限 ' + (state.maxClasses || 1024);
    $('#no-tags').hidden = Boolean(groups.length);
    $('#no-tags').textContent = search || $('#tag-filter').value ? '没有符合条件的标签或分组。' : '还没有标签。先创建分组或直接添加标签。';
    const canMove = sort === 'manual' && !search.trim();
    const nodes = groups.map((group, index) => {
      const details = section(group, Boolean(search) || (this.expanded.get(group.name) ?? index < 5),
        open => {
          if (!details.isConnected) return;
          if (!search) this.expanded.set(group.name, open);
          this.foldLabel();
        }, list => {
          if (!group.labels.length) {
            list.append(element('p', '分组内还没有标签。', 'subtle'));
            return;
          }
          portion(list, group.labels, 50, (row, i) => {
            const entry = element('div', undefined, 'tag-row');
            entry.append(button(row.title, '编辑「' + row.display + '」', () => this.edit('label', row), 'tag-name'),
              button((row.count - row.validation) + ' 训练 · ' + row.validation + ' 验证', '查看「' + row.display + '」的样本',
                () => this.filterLibrary(row.name), 'text tag-samples'),
              element('span', row.threshold == null ? '默认阈值' : '阈值 ' + row.threshold.toFixed(2), 'limit-value'));
            const tools = element('div', undefined, 'actions tag-tools');
            if (canMove) this.arrows(tools, 'label', row.name, i, group.labels.length);
            tools.append(button('编辑', '编辑标签「' + row.display + '」', () => this.edit('label', row)));
            entry.append(tools);
            return entry;
          });
        });
      const tools = element('div', undefined, 'actions tag-tools');
      if (group.name) {
        if (canMove && !$('#tag-filter').value) this.arrows(tools, 'group', group.name, index, catalog.groups.length);
        tools.append(button('编辑分组', '编辑分组「' + group.name + '」', () => this.edit('group', group)));
      }
      tools.append(button('＋ 标签', '在分组下添加标签', () => this.edit('label', null, group.name)));
      details.firstElementChild.append(tools);
      return details;
    });
    $('#tag-groups').replaceChildren(...nodes);
    this.foldLabel();
  }

  foldLabel() {
    $('#fold').hidden = !$('#tag-groups').children.length;
    $('#fold').textContent = $('#tag-groups details[open]') ? '全部折叠' : '全部展开';
  }

  arrows(tools, kind, name, i, length) {
    const move = direction => this.app.action({ action: 'move', kind, name, direction });
    const title = kind === 'label' ? this.app.describe(name) : name;
    const up = button('↑', '上移「' + title + '」', () => move('up'));
    const down = button('↓', '下移「' + title + '」', () => move('down'));
    up.disabled = i === 0;
    down.disabled = i === length - 1;
    tools.append(up, down);
  }

  edit(kind, item, group = '') {
    this.item = item;
    this.isGroup = kind === 'group';
    this.importing = kind === 'importLabels';
    $('#name-field').hidden = $('#setting-name').disabled = this.importing;
    $('#names-field').hidden = $('#setting-names').disabled = !this.importing;
    $('#setting-names').value = '';
    $('#setting-error').textContent = '';
    $('#settings-title').textContent = this.importing ? '批量创建标签'
      : (item ? '编辑' : '新建') + (this.isGroup ? '分组' : '标签');
    $('#setting-name').value = item?.title ?? item?.name ?? '';
    $('#exclusive-field').hidden = $('#region-field').hidden = !this.isGroup;
    if (this.isGroup) {
      const update = region => {
        this.region = region;
        $('#setting-region').textContent = regionText(region);
        $('#reset-region').hidden = !region;
      };
      update(item?.region ?? null);
      $('#edit-region').onclick = () => this.crop.fromSource({ region: this.region, update });
      $('#reset-region').onclick = () => update(null);
    }
    $('#category-field').hidden = $('#threshold-field').hidden = this.isGroup;
    groupOptions($('#setting-category'), this.app.catalog.groups, false);
    $('#setting-category').value = item?.category ?? group;
    $('#setting-exclusive').value = item?.exclusive ? 'single' : 'multi';
    $('#setting-threshold').value = item?.threshold ?? '';
    $('#setting-help').textContent = this.importing
      ? '每行一个名称，最多 32 个字符。同组已有标签自动跳过，其他分组可以使用相同名称。新标签采用上方设置。'
      : this.isGroup
      ? '单选分组内，每张画面只能标注和识别一个标签。删除分组后标签会移到未分组。'
      : '阈值范围为 0 到 1，越高越严格。调整阈值后立即生效，重新训练可更新评估。' +
        (item?.count ? '改名后需重新训练。删除前请先移除样本上的该标签。' : '');
    $('#remove-setting').hidden = !item || Boolean(item.count);
    this.dialog.showModal();
    $(this.importing ? '#setting-names' : '#setting-name').focus();
  }

  async submit() {
    const name = $('#setting-name').value.trim();
    const value = $('#setting-threshold').value;
    const settings = { threshold: value === '' ? null : Number(value), category: $('#setting-category').value };
    if (this.importing) {
      const names = [...new Set($('#setting-names').value.split(/\r?\n/).map(row => row.trim()).filter(Boolean))];
      if (!names.length || names.length > this.app.state.maxClasses) {
        $('#setting-error').textContent = '请填写 1 到 ' + this.app.state.maxClasses + ' 个标签。';
        return;
      }
      const invalid = names.find(row => row.length > 32 || /[\x00-\x1f\x7f]/.test(row));
      if (invalid) {
        $('#setting-error').textContent = '「' + invalid.slice(0, 32) + '」名称过长或含控制字符。';
        return;
      }
      await this.send({ action: 'importLabels', names, ...settings });
      return;
    }
    if (!name) {
      $('#setting-error').textContent = '请输入名称。';
      return;
    }
    const previous = this.item?.name;
    await this.send(this.isGroup ? { action: 'group', name, previous, region: this.region, exclusive: $('#setting-exclusive').value === 'single' }
      : { action: 'configure', name, previous, ...settings });
  }

  async remove() {
    const name = this.item.name;
    if (!confirm(this.isGroup ? '删除分组「' + name + '」并将其标签移到未分组？' : '删除空标签「' + this.app.describe(name) + '」？')) return;
    await this.send(this.isGroup ? { action: 'dropGroup', name } : { action: 'label', label: name, saved: false });
  }

  async send(data) {
    const controls = this.dialog.querySelectorAll('button');
    for (const control of controls) control.disabled = true;
    try {
      if (await this.app.action(data)) {
        this.dialog.close();
        if (data.action === 'importLabels') {
          const changed = this.app.state.changed;
          $('#notice').textContent = '已创建 ' + changed + ' 个标签，跳过 ' + (data.names.length - changed) + ' 个已有标签。';
        }
        if (['configure', 'group', 'importLabels'].includes(data.action)) {
          $('#tag-search').value = $('#tag-filter').value = '';
          this.expanded.set(data.action === 'group' ? data.name : data.category, true);
          this.draw();
        }
      } else $('#setting-error').textContent = $('#notice').textContent;
    } finally {
      for (const control of controls) control.disabled = false;
    }
  }
}
