const get = id => document.getElementById(id);
let data;
let busy = false;

function message(text, error = false) {
  get('notice').textContent = text;
  get('notice').classList.toggle('error', error);
}

function providerChanged() {
  get('model').value = data.providers.find(row => row.id === get('provider').value)?.model ?? '';
  subscriptionHint();
}

function subscriptionHint() {
  const sub = data.providers.find(row => row.id === get('provider').value && row.subscription);
  const hint = get('subscription-hint');
  hint.hidden = !sub;
  hint.textContent = sub ? (sub.loggedIn ? '已登录。' : '尚未登录，保存后需在上方登录才能使用。') +
    '使用 Codex SDK 订阅。模型名填 default 可由 Codex 自动选择。' : '';
}

function selectSubscription(id) {
  get('provider').value = id;
  providerChanged();
  get('model').focus();
  get('model').select();
}

function renderSubscriptions(providers, agents) {
  const list = get('subscriptions');
  list.replaceChildren();
  for (const sub of providers.filter(row => row.subscription)) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = sub.name + (sub.loggedIn ? ' · 已登录' : ' · 未登录');
    const connect = document.createElement('button');
    connect.className = 'connect';
    connect.textContent = sub.loggedIn ? '配置 Agent' : '登录 ChatGPT';
    connect.onclick = () => sub.loggedIn ? selectSubscription(sub.id) : login(sub);
    item.append(label, connect);
    if (!sub.configured) {
      const remove = document.createElement('button');
      remove.textContent = '移除';
      remove.onclick = () => {
        if (agents.some(agent => agent.provider === sub.id)) return message('请先删除使用此订阅的 Agent 配置。', true);
        if (confirm('退出并移除助手中的「' + sub.name + '」？')) void sync({action:'removeSubscription', provider:sub.id});
      };
      item.append(remove);
    }
    list.append(item);
  }
}

const dialog = get('codex-login');
let loginSession;
function cancelLogin() {
  const task = loginSession?.task;
  loginSession = undefined;
  get('login-code').textContent = '';
  dialog.close();
  if (task) void requestSettings({action:'cancelLogin', task}, true).catch(() => {});
}
get('cancel-login').onclick = cancelLogin;
dialog.oncancel = cancelLogin;
window.addEventListener('pagehide', () => { if (loginSession) cancelLogin(); });

async function login(sub) {
  const session = loginSession = {};
  get('login-title').textContent = '登录 ' + sub.name;
  get('login-status').textContent = '正在请求设备验证码…';
  get('login-device').hidden = true;
  dialog.showModal();
  try {
    let status = await requestSettings({action:'loginSubscription', provider:sub.id});
    session.task = status.task;
    if (session !== loginSession) {
      if (session.task) await requestSettings({action:'cancelLogin', task:session.task});
      return;
    }
    while (session === loginSession) {
      if (status.state === 'success') {
        session.task = undefined;
        cancelLogin();
        await sync();
        if (data.providers.some(row => row.id === sub.id && row.loggedIn)) selectSubscription(sub.id);
        return;
      }
      if (status.state === 'failed') throw Error('设备登录失败或已过期，请检查网络和是否有其他登录任务，再重试。');
      if (status.state === 'waiting') {
        get('login-status').textContent = '等待你在浏览器完成授权…';
        get('login-code').textContent = status.code;
        get('login-device').hidden = false;
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
      if (session !== loginSession) return;
      status = await requestSettings({action:'loginStatus', task:session.task});
    }
  } catch (error) {
    if (session !== loginSession) return;
    cancelLogin();
    message(error.message, true);
  }
}

function selectedEntry() {
  return data.searchEntries.entries.find(entry => entry.id === get('search-entry').value);
}

function editSearch() {
  const entry = selectedEntry();
  get('search-name').value = entry?.name ?? '';
  get('engine').disabled = !!entry;
  get('engine').value = entry?.settings.provider ?? 'codex';
  get('max-calls').value = entry?.settings.maxCalls ?? 2;
  get('cached').value = String(entry?.settings.cached ?? true);
  get('delete-search').hidden = !entry;
  engineChanged();
}

function engineChanged() {
  const glm = get('engine').value === 'glm';
  const hasKey = selectedEntry()?.settings.hasKey;
  get('glm-field').hidden = !glm;
  get('glm-key').value = '';
  get('glm-key').required = glm && !hasKey;
  get('glm-key').placeholder = hasKey ? '已保存，留空保留' : '输入 GLM 搜索密钥';
  get('cache-field').hidden = get('engine').value !== 'codex';
}

function addConnectionTest(item, agent) {
  const connections = agent.connections ?? [];
  if (!connections.length) return;
  const select = document.createElement('select');
  select.setAttribute('aria-label', agent.name + ' 的测试连接');
  connections.forEach(({runtime, keyId}, index) => {
    const name = runtime === 'codex' ? 'Codex SDK' : 'Mastra';
    select.add(new Option(name + (keyId ? ' · 密钥 #' + keyId : ' · 订阅'), String(index)));
  });
  const button = document.createElement('button');
  button.className = 'connect';
  button.textContent = '测试连接';
  const feedback = document.createElement('output');
  feedback.setAttribute('role', 'status');
  select.onchange = () => { feedback.textContent = ''; };
  button.onclick = async () => {
    if (busy) return;
    busy = true;
    const connection = connections[select.selectedIndex];
    const locked = [...document.querySelectorAll('button:enabled, #agents select:enabled')];
    locked.forEach(control => control.disabled = true);
    feedback.className = '';
    feedback.textContent = '正在等待模型回复，最长 60 秒…';
    try {
      const result = await requestSettings({action:'testAgent',id:agent.id,...connection});
      feedback.className = result.ok ? 'success' : 'error';
      feedback.textContent = result.message + ' 用时 ' + (result.elapsedMs / 1000).toFixed(2) + ' 秒';
    } catch {
      feedback.className = 'error';
      feedback.textContent = '测试请求失败，请检查本地服务并刷新配置。';
    } finally {
      locked.forEach(control => control.disabled = false);
      busy = false;
    }
  };
  item.append(select, button, feedback);
}

/** 只展示服务商、模型与密钥记录编号。 */
function list(id, rows, describe, remove) {
  const container = get(id);
  container.replaceChildren();
  for (const row of rows) {
    const item = document.createElement('li');
    const label = describe(row);
    const title = document.createElement('span');
    title.textContent = label;
    item.append(title);
    if (id === 'agents') addConnectionTest(item, row);
    if (id === 'speech-keys' && row.provider === 'qwen') {
      const manage = document.createElement('button');
      manage.className = 'manage-voices';
      manage.textContent = '音色管理';
      manage.onclick = () => openVoices(row.id);
      item.append(manage);
    }
    const button = document.createElement('button');
    button.textContent = '删除';
    button.onclick = () => {
      if (confirm('确定删除「' + label + '」？使用该配置的连接可能失效。')) void sync(remove(row));
    };
    item.append(button);
    container.append(item);
  }
}

function render(editId) {
  const { agents, providers, keys, speechProviders, speechKeys, searchEntries } = data;
  const name = id => providers.find(row => row.id === id)?.name ?? id;
  for (const [id, choices] of [['key-provider', providers.filter(row => !row.subscription)],
    ['provider', providers], ['speech-provider', speechProviders]]) {
    const select = get(id);
    const previous = select.value;
    select.replaceChildren(...choices
      .map(row => new Option(row.name + (row.subscription ? ' · Codex SDK 订阅' + (row.loggedIn ? '' : '（未登录）') : ''), row.id)));
    if (choices.some(row => row.id === previous)) select.value = previous;
    else if (id === 'provider') providerChanged();
  }
  if (!get('model').value) providerChanged();
  subscriptionHint();
  renderSubscriptions(providers, agents);
  list('keys', keys, row => name(row.provider) + ' · 密钥 #' + row.id + ' · ' + row.createdAt + ' UTC',
    row => ({ action: 'deleteKey', id: row.id, provider: row.provider }));
  list('speech-keys', speechKeys, row => {
    const provider = speechProviders.find(item => item.id === row.provider);
    return provider.name + ' · 密钥 #' + row.id + ' · ' + row.createdAt + ' UTC';
  }, row => ({ action: 'deleteSpeechKey', id: row.id, provider: row.provider }));
  list('agents', agents, row => {
    const sub = providers.find(item => item.id === row.provider && item.subscription);
    if (sub) return [row.name, sub.name, row.model, sub.loggedIn ? 'Codex SDK 订阅' : '订阅未登录'].join(' · ');
    const available = keys.some(key => key.provider === row.provider);
    return [row.name, name(row.provider), row.model].join(' · ') + (available ? '' : ' · 尚未配置连接');
  }, row => ({ action: 'deleteAgent', id: row.id }));
  const { entries, activeId } = searchEntries;
  const options = () => entries.map(row => new Option(row.name + ' · ' + row.settings.provider, row.id));
  get('active-search').replaceChildren(new Option('关闭搜索', ''), ...options());
  get('active-search').value = activeId ?? '';
  get('search-entry').replaceChildren(new Option('＋ 新增连接', ''), ...options());
  get('search-entry').value = editId ?? activeId ?? '';
  editSearch();
}

async function requestSettings(change, keepalive = false) {
  const response = await fetch('/api/settings', {
    credentials: 'omit', cache: 'no-store', keepalive,
    ...(change && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function sync(change) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('button').forEach(button => button.disabled = true);
  try {
    const result = await requestSettings(change);
    const searchChange = change?.change;
    const savedId = searchChange?.action === 'save'
      ? searchChange.id ?? result.searchEntries.entries.at(-1).id : undefined;
    data = result;
    if (change?.action === 'key') {
      get('secret').value = '';
      get('provider').value = change.provider;
      providerChanged();
    }
    if (change?.action === 'speechKey') get('speech-secret').value = '';
    if (change?.action === 'agent') get('name').value = '';
    if (change?.action === 'addSubscription') get('subscription-name').value = '';
    render(savedId);
    if (savedId && savedId !== data.searchEntries.activeId) {
      message('连接已保存，尚未启用。请在「当前连接」中选择并应用。');
    } else {
      message(change ? '设置已保存。刷新已打开的助手页面即可使用。' : '');
    }
  } catch (error) {
    message(error.message || '无法读取系统设置。', true);
  } finally {
    busy = false;
    document.querySelectorAll('button').forEach(button => button.disabled = !data);
  }
}

get('provider').onchange = providerChanged;
get('refresh-subscriptions').onclick = () => sync();
get('subscription').onsubmit = event => {
  event.preventDefault();
  const name = get('subscription-name').value.trim();
  if (!name || data.providers.some(row => row.subscription && row.name === name)) return message('请填写未使用的账户名称。', true);
  void sync({action:'addSubscription', name});
};
get('engine').onchange = engineChanged;
get('search-entry').onchange = editSearch;
get('activation').onsubmit = event => {
  event.preventDefault();
  void sync({ action: 'search', change: { action: 'activate', id: get('active-search').value || null } });
};
get('delete-search').onclick = () => {
  const entry = selectedEntry();
  if (entry && confirm('确定删除搜索连接「' + entry.name + '」及其密钥？')) {
    void sync({ action: 'search', change: { action: 'delete', id: entry.id } });
  }
};
get('key').onsubmit = event => {
  event.preventDefault();
  void sync({ action: 'key', provider: get('key-provider').value, apiKey: get('secret').value });
};
get('speech-key').onsubmit = event => {
  event.preventDefault();
  void sync({ action: 'speechKey', provider: get('speech-provider').value, apiKey: get('speech-secret').value });
};
get('agent').onsubmit = event => {
  event.preventDefault();
  const model = get('model').value.trim();
  void sync({ action: 'agent', name: get('name').value.trim() || model, provider: get('provider').value, model });
};
get('search').onsubmit = event => {
  event.preventDefault();
  const entry = selectedEntry();
  const { hasKey, ...settings } = entry?.settings ?? { count: 5 };
  settings.provider = get('engine').value;
  settings.maxCalls = Number(get('max-calls').value);
  settings.cached = get('cached').value === 'true';
  if (settings.provider === 'glm' && get('glm-key').value) settings.apiKey = get('glm-key').value;
  const value = { name: get('search-name').value.trim(), settings };
  void sync({ action: 'search', change: { action: 'save', id: entry?.id, value } });
};
let voiceRevision = 0;
function openVoices(id) {
  const dialog = get('voice-dialog'), select = get('voice-id'), name = get('voice-name');
  const revision = ++voiceRevision;
  const active = () => dialog.open && revision === voiceRevision;
  const status = get('voice-status'), save = get('voice-save'), refresh = get('voice-refresh');
  let rows = [];
  function note(text, error = false) {
    status.textContent = text;
    status.classList.toggle('error', error);
  }
  function lock(pending) {
    refresh.disabled = pending;
    select.disabled = name.disabled = save.disabled = pending || !rows.length;
  }
  function choose() {
    const row = rows[select.selectedIndex];
    name.value = row?.name ?? '';
    save.textContent = row?.name ? '保存名称' : '添加音色';
    note(row ? row.id + ' · ' + row.model : '此密钥暂无可用的千问自定义音色。');
  }
  async function load() {
    rows = [];
    select.replaceChildren();
    name.value = '';
    lock(true);
    note('正在查询云端音色…');
    try {
      const result = await requestSettings({ action: 'listQwenVoices', id });
      if (!active()) return;
      rows = result.voices;
      select.replaceChildren(...rows.map(option));
      choose();
    } catch {
      if (active()) note('查询失败，请检查千问密钥和网络后刷新。', true);
    } finally {
      if (active()) lock(false);
    }
  }
  function option(row) {
    return new Option(row.name ? row.name + ' · ' + row.id : row.id, row.id);
  }
  get('voice-title').textContent = '千问音色管理 · 密钥 #' + id;
  get('voice-close').onclick = () => dialog.close();
  refresh.onclick = load;
  select.onchange = choose;
  get('voice-form').onsubmit = async event => {
    event.preventDefault();
    const row = rows[select.selectedIndex], value = name.value.trim();
    if (!value) return note('请输入显示名称。', true);
    lock(true);
    note('正在核对并保存音色…');
    try {
      await requestSettings({ action: 'saveQwenVoice', id, voice: row.id, name: value });
      if (!active()) return;
      row.name = value;
      select.selectedOptions[0].textContent = option(row).textContent;
      choose();
      note('已保存「' + value + '」。请在助手语音设置中刷新音色列表。');
    } catch {
      if (active()) note('保存失败，请刷新并确认该音色仍可用。', true);
    } finally {
      if (active()) lock(false);
    }
  };
  dialog.showModal();
  void load();
}

await sync();
