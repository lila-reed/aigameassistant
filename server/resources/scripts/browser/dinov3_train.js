import { $, api, notice, Studio } from './dinov3.js';
import { SharedGallery } from './dinov3_gallery.js';
import { CropEditor } from './dinov3_crop.js';
import { LabelManager, LabelPicker } from './dinov3_labels.js';
import { Assessment, SampleLibrary } from './dinov3_library.js';

let activeView;
let pickerVersion = -1;
let initialized = false;
let importing = false;
let stopImport = false;
let previous;
const app = new Studio({ multiple: true, render, sourceChanged: showFrames });
const label = $('#label');

const processPanel = $('#process-panel');
const target = $('#target');
$('.source-toolbar').append($('#process'));
$('#preview').before(processPanel);
let windows = [];
let loading = false;
let collecting = false;
let captureVersion = 0;
let nextCapture;
let batchTarget;

function showFrames() {
  const frames = app.source.captures;
  if (!frames.length) batchTarget = null;
  $('#captures').hidden = !frames.length;
  $('#captures').replaceChildren(...frames.map((image, index) => {
    const button = document.createElement('button');
    button.title = '移除第 ' + (index + 1) + ' 帧';
    const img = document.createElement('img');
    img.alt = button.title;
    img.src = 'data:image/jpeg;base64,' + image;
    button.append(img);
    button.onclick = () => app.source.showCaptures(frames.filter((_, i) => i !== index));
    return button;
  }));
}

function stopCapture() {
  clearTimeout(nextCapture);
  captureVersion++;
  collecting = loading = false;
  if (!importing) app.source.lock(false);
}

function hidePanel() {
  stopCapture();
  windows = [];
  target.replaceChildren();
  processPanel.hidden = true;
  $('#process').setAttribute('aria-expanded', 'false');
}

function captureControls() {
  if (app.state.phase !== 'ready' && !processPanel.hidden && !importing) hidePanel();
  $('#process').hidden = !app.state.windows;
  $('#process').disabled = !app.ready || importing;
  const busy = loading || collecting || importing;
  $('#reload').disabled = target.disabled = $('#interval').disabled = busy;
  $('#snap').disabled = busy || !target.value;
  $('#collect').disabled = !collecting && (busy || !target.value);
  $('#collect').textContent = collecting ? '停止采集' : '定时采集';
  $('#collect').classList.toggle('danger', collecting);
  $('#captures').inert = busy;
  $('#capture-status').textContent = collecting ? '采集中 · 已暂存 ' + app.source.captures.length + ' / 20 帧，切回游戏即可。'
    : loading ? '读取中…' : '仅截取所选窗口，保持窗口非最小化。定时采集最多 20 帧，黑屏时请用共享窗口。';
}

async function refreshWindows() {
  const version = ++captureVersion;
  loading = true;
  controls();
  notice();
  try {
    const result = await api({ action: 'windows' });
    if (version !== captureVersion) return;
    windows = result.windows;
    target.replaceChildren(new Option(windows.length ? '请选择进程窗口' : '没有可用窗口', ''),
      ...windows.map(({ process, pid, title }, i) => new Option(process + ' · PID ' + pid + ' · ' + title, String(i))));
    if (batchTarget) {
      const index = windows.findIndex(w => w.pid === batchTarget.pid && w.handle === batchTarget.handle);
      if (index !== -1) target.value = String(index);
    }
  } catch (error) {
    if (version === captureVersion) notice(error.message, true);
  } finally {
    if (version === captureVersion) {
      loading = false;
      controls();
    }
  }
}

function beginCapture(repeat) {
  const selected = windows[Number(target.value)];
  if (!selected || !target.value || loading || collecting) return;
  const { pid, handle } = selected;
  if (app.source.count && (batchTarget?.pid !== pid || batchTarget.handle !== handle)) {
    if (!confirm('切换到选中的进程窗口并清空当前预览？已入库的样本会保留。')) return;
    app.source.clear();
  }
  if (app.source.count >= 20) return notice('已暂存 20 帧，请先标注入库或清空预览。', true);
  notice();
  app.source.lock(true);
  collecting = repeat;
  const version = ++captureVersion;
  let attempts = 0;
  async function snap() {
    if (version !== captureVersion) return;
    loading = true;
    controls();
    try {
      const { image } = await api({ action: 'capture', pid, handle });
      if (version !== captureVersion) return;
      attempts++;
      if (!app.source.captures.includes(image)) {
        batchTarget = selected;
        app.source.showCaptures([...app.source.captures, image]);
      } else if (!repeat) notice('画面与之前相同，已跳过重复帧。');
      if (collecting && attempts < 20 && app.source.count < 20) {
        nextCapture = setTimeout(snap, Number($('#interval').value) * 1000);
      } else {
        if (collecting) notice('本轮采集完成，已跳过重复帧。请确认截图并标注。');
        stopCapture();
      }
    } catch (error) {
      if (version !== captureVersion) return;
      stopCapture();
      notice(error.message, true);
    } finally {
      if (version === captureVersion) loading = false;
      controls();
    }
  }
  void snap();
}

$('#process').onclick = () => {
  if (!processPanel.hidden) {
    hidePanel();
    controls();
    return;
  }
  processPanel.hidden = false;
  $('#process').setAttribute('aria-expanded', 'true');
  void refreshWindows();
};
target.onchange = controls;
$('#reload').onclick = refreshWindows;
$('#snap').onclick = () => beginCapture(false);
$('#collect').onclick = () => {
  if (collecting) {
    stopCapture();
    controls();
  } else beginCapture(true);
};
window.addEventListener('pagehide', hidePanel);

const picker = new LabelPicker(label, $('#suggestions'), $('#chosen'), controls);
const library = new SampleLibrary(app);
const crop = new CropEditor(app);
const gallery = new SharedGallery(app, crop);
const manager = new LabelManager(app, name => library.filter(name), crop);
const assessment = new Assessment(app, library);
const method = $('#method');
const defaultThreshold = $('#default-threshold');

function navigate() {
  const initial = !activeView;
  const view = location.hash.slice(1);
  activeView = ['tags', 'photos', 'samples', 'assessment'].includes(view) ? view : 'capture';
  if (activeView !== 'capture') {
    hidePanel();
    if (app.source.live || app.source.sharing) app.source.clear();
  }
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== activeView;
  for (const link of document.querySelectorAll('.studio-tabs a')) {
    if (link.hash === '#' + activeView) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  notice();
  app.render();
  if (activeView === 'photos') void gallery.load(gallery.offset);
  if (!initial) $('.studio-tabs').scrollIntoView?.({ block: 'nearest' });
}

function controls() {
  const { total, phase, trained, progress, maxSamples } = app.state;
  captureControls();
  const enabled = app.ready && !importing && !collecting && !loading;
  const count = app.source.count;
  const onlyPhoto = $('#destination').value === 'gallery';
  $('#crop-source').disabled = !count || app.pending || collecting || loading || ['connecting', 'offline', 'training'].includes(phase);
  const current = label.value.trim();
  const n = picker.selected.size;
  $('#selection-hint').textContent = onlyPhoto ? '仅保存原图，不添加标签，也不计入当前分类器。' : n ? '已选 ' + n + ' 个标签，再次点击可取消。'
    : '可多选。单选分组内选择新标签会替换同组旧标签。';
  $('#save-label').textContent = app.catalog.labels.some(row => row.title === current) ? '选中标签' : '＋ 添加标签';
  $('#save-label').disabled = !current || app.pending || collecting || loading || ['connecting', 'offline', 'training'].includes(phase);
  $('#add').disabled = !enabled || !count || (!onlyPhoto && (!n || total + count > maxSamples));
  $('#cancel-import').hidden = !importing || count < 2;
  $('#cancel-import').disabled = stopImport;
  if (!importing) {
    $('#add').textContent = onlyPhoto ? '存入共享图库' : total + count > maxSamples ? '超出样本上限' : app.source.live ? '截取当前帧并加入'
      : count > 1 ? '加入 ' + count + ' 张样本' : '加入样本库';
  }
  $('#train').disabled = !enabled || app.labels.length < 2;
  $('#train').hidden = Boolean(progress);
  $('#train').textContent = trained ? '重新训练' : '开始训练';
  $('#cancel').hidden = !progress || app.state.trainingProfile !== app.state.profile?.id;
  $('#cancel').disabled = app.pending || Boolean(progress?.cancelled);
  $('#test').hidden = !trained || Boolean(progress);
  $('#suggestions').inert = $('#chosen').inert = importing;
  label.disabled = $('#destination').disabled = importing;
  $('#power').disabled ||= importing;
  method.disabled = $('#training-mode').disabled = defaultThreshold.disabled = Boolean(progress) || app.pending;
  $('#method-tip').textContent = (method.value === 'linear'
    ? '线性判别利用每个标签的正例与负例。没有负例的标签暂用余弦中心。'
    : '余弦中心比较截图和各标签平均特征的相似度。') +
    ($('#training-mode').value === 'full' ? '全量重算会用缓存特征重建全部训练统计。' : '增量训练只为缺少特征的截图运行 DINOv3。') +
    '单独设置的标签阈值优先。';
}

function render(state) {
  const { phase, total, validation, cached, progress, trained } = state;
  if (!initialized && state.revision !== undefined) {
    method.value = trained?.method ?? 'centroid';
    defaultThreshold.value = (trained?.defaultThreshold ?? 0.5).toFixed(2);
    initialized = true;
  }
  $('#tag-count').textContent = app.catalog.labels.length;
  $('#library-count').textContent = total;
  if (activeView === 'capture' && pickerVersion !== app.catalog.revision) {
    pickerVersion = app.catalog.revision;
    const catalog = new Set(app.catalog.labels.map(row => row.name));
    picker.update(app.catalog, [...picker.selected].filter(name => catalog.has(name)));
  }
  if (activeView === 'photos') gallery.controls();
  if (activeView === 'tags') manager.refresh();
  if (activeView === 'samples') library.refresh();
  if (activeView === 'assessment') void assessment.refresh();
  controls();
  const other = progress && state.trainingProfile !== state.profile?.id;
  $('#progress').hidden = !progress || other;
  $('#trained').textContent = progress && !other ? '训练中' : trained ? '已训练' : '未训练';
  $('#trained').classList.toggle('success', Boolean(trained && !progress));
  $('#summary').textContent = (total - validation) + ' 张训练 · ' + validation + ' 张验证 · ' + app.labels.length + ' 个训练标签';
  const guide = $('#guide');
  $('#trained').removeAttribute('title');
  if (other) {
    guide.textContent = '「' + state.profiles.find(item => item.id === state.trainingProfile)?.name + '」正在训练，完成后可开始本次训练。';
  } else if (progress) {
    $('#progress').max = Math.max(1, progress.total);
    $('#progress').value = progress.done;
    const stages = { features: '提取画面特征', rebuild: '重建训练统计', evaluation: '评估识别效果' };
    guide.textContent = progress.cancelled ? '正在取消，已提取的特征会保留…'
      : stages[progress.stage] + ' ' + progress.done + ' / ' + progress.total + ' · 复用 ' + progress.cached + ' 份特征';
  } else if (trained) {
    $('#trained').title = new Date(trained.trainedAt).toLocaleString('zh-CN', { hour12: false }) + ' 完成训练';
    guide.textContent = (trained.method === 'linear' ? '线性判别' : '余弦中心') +
      (trained.multi ? ' · 多标签' : ' · 单标签') + ' · 耗时 ' + trained.durationMs + ' ms' +
      (trained.hasReport ? ' · 可查看评估和错例' : ' · 重新训练可更新评估');
  } else if (app.labels.length < 2) {
    guide.textContent = phase === 'ready' ? '训练集至少需要两种标签。建议每种标签采集多张不同画面。'
      : '先启动模型，再添加至少两种标签的训练样本。';
  } else {
    guide.textContent = '已缓存 ' + cached + ' 份特征，待提取 ' + (state.featureTotal - cached) + ' 份。' +
      (phase !== 'ready' ? '启动模型后可开始训练。' : validation ? '验证集仅用于评估。' : '未指定验证集，将自动评估。');
  }
  if (previous?.phase === 'training' && previous.trainingProfile === state.profile?.id && phase === 'ready' && !state.error) {
    notice(previous.progress?.cancelled ? '已取消训练。' : '训练完成，可以查看评估或前往运行测试。');
  }
  previous = state;
}

$('#cancel-import').onclick = () => {
  stopImport = true;
  $('#cancel-import').disabled = true;
  $('#add').textContent = '正在停止…';
};

$('#annotation').onsubmit = async event => {
  event.preventDefault();
  if ($('#add').disabled) return;
  const names = [...picker.selected];
  const onlyPhoto = $('#destination').value === 'gallery';
  const validation = $('#destination').value === 'validation';
  const count = app.source.count;
  const version = app.source.version;
  importing = true;
  stopImport = false;
  app.source.lock(true);
  app.pending = true;
  app.revision++;
  app.render();
  const done = new Set();
  let problem = '';
  let latest;
  try {
    for (let i = 0; i < count && version === app.source.version && !stopImport; i++) {
      $('#add').textContent = '正在加入 ' + (i + 1) + ' / ' + count;
      try {
        const image = await app.source.frame(i);
        if (version !== app.source.version || stopImport) break;
        latest = await api(onlyPhoto ? { action: 'photo', image } : { action: 'sample', label: names, image, validation });
        done.add(i);
      } catch (error) {
        problem = error.message;
        if (error instanceof TypeError || error.status >= 500) break;
      }
    }
    if (latest) await app.receive(latest);
    if (version !== app.source.version) return;
    const retained = await app.source.discardImported(done);
    const success = done.size;
    const selected = names.length > 4 ? names.length + ' 个标签的' : '「' + app.caption(names) + '」';
    const message = onlyPhoto ? '已存入共享图库 ' + success + ' 张。' : '已加入 ' + success + ' 张' + selected + (validation ? '验证' : '训练') + '样本。';
    notice(success === count ? message : (stopImport ? '已停止导入。' : '') + message +
      '未加入 ' + (count - success) + ' 张。' + problem +
      (retained ? ' 剩余画面已保留在预览中。' : ' 再次导入会跳过已有截图。'), Boolean(problem));
  } catch (error) {
    notice('已加入 ' + done.size + ' 张，刷新样本库失败。' + error.message, true);
  } finally {
    app.pending = importing = false;
    app.source.lock(false);
    app.render();
    app.schedule();
  }
};

$('#save-label').onclick = async () => {
  const name = label.value.trim();
  if (!name) return;
  const key = picker.resolve(name);
  if (!key) return notice('有多个同名标签，请在下方按分组选择。', true);
  if (picker.byName.has(key) || await app.action({ action: 'label', label: name, saved: true })) {
    picker.include(key);
    label.focus();
    notice('已选中「' + app.describe(key) + '」，可以继续选择其他标签。');
  }
};
label.onkeydown = event => {
  if (!event.isComposing && event.key === 'Enter') {
    event.preventDefault();
    $('#save-label').click();
  }
};
$('#destination').onchange = method.onchange = $('#training-mode').onchange = controls;
$('#train').onclick = () => {
  if (!defaultThreshold.reportValidity()) return;
  void app.action({ action: 'train', method: method.value, threshold: Number(defaultThreshold.value),
    rebuild: $('#training-mode').value === 'full' });
};
$('#cancel').onclick = () => app.action({ action: 'cancel' });
window.addEventListener('hashchange', navigate);
navigate();
