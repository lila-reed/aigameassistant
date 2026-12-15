const get = id => document.getElementById(id);
let data;
let busy = false;

function message(text, error = false) {
  get('notice').textContent = text;
  get('notice').classList.toggle('error', error);
}

function providerChanged() {
  get('model').value = data.providers.find(row => row.id === get('provider').value)?.model ?? '';
}

function engineChanged() {
  const glm = get('engine').value === 'glm';
  get('glm-field').hidden = !glm;
  get('glm-key').required = glm && !data.search.hasKey;
  get('glm-key').placeholder = data.search.hasKey ? '已保存，留空保留' : '输入 GLM 搜索密钥';
  get('cache-field').hidden = get('engine').value !== 'codex';
}

/** 只展示服务商、模型与密钥记录编号。 */
function list(id, rows, describe, remove) {
  const container = get(id);
  container.replaceChildren();
  for (const row of rows) {
    const item = document.createElement('li');
    const label = describe(row);
    item.textContent = label;
    const button = document.createElement('button');
    button.textContent = '删除';
    button.onclick = () => {
      if (confirm('确定删除「' + label + '」？使用该配置的连接可能失效。')) void sync(remove(row));
    };
    item.append(button);
    container.append(item);
  }
}

function render() {
  const { agents, providers, keys, search } = data;
  const name = id => providers.find(row => row.id === id)?.name ?? id;
  for (const id of ['key-provider', 'provider']) {
    const select = get(id);
    const previous = select.value;
    select.replaceChildren(...providers.filter(row => id === 'provider' || !row.subscription)
      .map(row => new Option(row.name + (row.subscription ? ' · Codex 订阅' : ''), row.id)));
    if (previous) select.value = previous;
  }
  if (!get('model').value) providerChanged();
  list('keys', keys, row => name(row.provider) + ' · 密钥 #' + row.id + ' · ' + row.createdAt + ' UTC',
    row => ({ action: 'deleteKey', id: row.id, provider: row.provider }));
  list('agents', agents, row => {
    const available = providers.some(item => item.id === row.provider && item.subscription) || keys.some(key => key.provider === row.provider);
    return [row.name, name(row.provider), row.model].join(' · ') + (available ? '' : ' · 尚未配置连接');
  }, row => ({ action: 'deleteAgent', id: row.id }));
  get('engine').value = search.provider;
  get('max-calls').value = search.maxCalls;
  get('cached').value = String(search.cached);
  engineChanged();
}

async function sync(change) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('button').forEach(button => button.disabled = true);
  try {
    const response = await fetch('/api/settings', {
      credentials: 'omit', cache: 'no-store',
      ...(change && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    data = result;
    if (change?.action === 'key') {
      get('secret').value = '';
      get('provider').value = change.provider;
      providerChanged();
    }
    if (change?.action === 'search') get('glm-key').value = '';
    if (change?.action === 'agent') get('name').value = '';
    render();
    message(change ? '设置已保存。刷新已打开的助手页面即可使用。' : '');
  } catch (error) {
    message(error.message || '无法读取系统设置。', true);
  } finally {
    busy = false;
    document.querySelectorAll('button').forEach(button => button.disabled = !data);
  }
}

get('provider').onchange = providerChanged;
get('engine').onchange = engineChanged;
get('key').onsubmit = event => {
  event.preventDefault();
  void sync({ action: 'key', provider: get('key-provider').value, apiKey: get('secret').value });
};
get('agent').onsubmit = event => {
  event.preventDefault();
  const model = get('model').value.trim();
  void sync({ action: 'agent', name: get('name').value.trim() || model, provider: get('provider').value, model });
};
get('search').onsubmit = event => {
  event.preventDefault();
  const { hasKey, ...settings } = data.search;
  settings.provider = get('engine').value;
  settings.maxCalls = Number(get('max-calls').value);
  settings.cached = get('cached').value === 'true';
  if (settings.provider === 'glm' && get('glm-key').value) settings.apiKey = get('glm-key').value;
  void sync({ action: 'search', settings });
};
await sync();
