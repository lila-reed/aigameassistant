import { $, api, notice, Studio } from './dinov3.js';

let continuous = false;
let pending = false;
let timer;
let session = 0;
let last;
let frames = 0;
let completed = [];
let classifier;
const app = new Studio({ render, sourceChanged: reset });
const rate = $('#rate');
const threshold = $('#threshold');
const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 2, hour12: false,
});

function stop() {
  session++;
  clearTimeout(timer);
  continuous = false;
  completed = [];
}

function reset() {
  stop();
  last = null;
  $('#recognized').removeAttribute('src');
  $('#recognized').hidden = true;
  $('#prediction').textContent = '等待识别';
  $('#prediction').classList.remove('success');
  $('#latency').textContent = $('#fps').textContent = '—';
  const empty = document.createElement('p');
  empty.className = 'subtle';
  empty.textContent = '完成识别后显示各标签的匹配程度。';
  $('#ranking').replaceChildren(empty);
}

function render({ phase, trained, total, validation, revision }) {
  if (classifier?.trainedAt !== trained?.trainedAt) {
    threshold.value = trained?.defaultThreshold ?? 0.5;
    $('#score-type').textContent = trained?.method === 'linear' ? '线性判别分数' : '余弦相似度';
    $('#threshold-value').textContent = Number(threshold.value).toFixed(2);
  }
  if (classifier?.revision !== revision) {
    classifier = { trainedAt: trained?.trainedAt, revision };
    reset();
  }
  if (!app.ready && (continuous || pending)) stop();
  const enabled = app.ready && trained && app.source.count && !pending;
  $('#train-link').hidden = Boolean(trained);
  $('#model-summary').textContent = phase === 'training' ? '正在训练，完成后可开始识别。'
    : !trained ? '当前样本尚未训练，请先训练分类器。'
      : phase !== 'ready' ? '已保存分类器，启动模型后可识别。'
        : app.labels.length + ' 个标签 · ' + (total - validation) + ' 张训练样本 · 每帧提取 ' + app.state.areas + ' 份特征';
  $('#once').disabled = !enabled || continuous;
  $('#live').disabled = !continuous && !enabled;
  $('#live').textContent = continuous ? '停止识别' : app.source.files.length ? '重复测速' : '连续识别';
  $('#live').classList.toggle('danger', continuous);
  $('#live').classList.toggle('primary', !continuous && app.source.live);
  $('#once').classList.toggle('primary', !app.source.live);
  $('#run-state').textContent = continuous ? '连续识别中' : pending ? '识别中' : last ? '识别完成' : '未运行';
  $('#annotate').hidden = !last;
  const blocked = !app.ready || pending && !continuous;
  $('#annotate').disabled = blocked;
  for (const button of $('#history').querySelectorAll('button')) button.disabled = blocked;
}

function applyThreshold() {
  $('#threshold-value').textContent = Number(threshold.value).toFixed(2);
  if (!last) return;
  const groups = new Set();
  last.labels = [];
  for (const score of last.scores) {
    if (score.similarity < (score.threshold ?? Number(threshold.value))) continue;
    if (score.exclusive && groups.has(score.exclusive)) continue;
    if (score.exclusive) groups.add(score.exclusive);
    last.labels.push(score.key);
    if (!last.multi) break;
  }
  $('#ranking').querySelectorAll('small').forEach((node, i) => {
    const { threshold: override, key } = last.scores[i];
    node.textContent = (override == null ? '默认 ' : '独立 ') + (override ?? Number(threshold.value)).toFixed(2);
    node.parentElement.classList.toggle('pass', last.labels.includes(key));
  });
  last.label = app.caption(last.labels);
  $('#prediction').textContent = last.label || '未知';
  $('#prediction').classList.toggle('success', Boolean(last.label));
}

function display(result, image, duration, time) {
  last = { image, scores: result.scores, multi: result.multi };
  if (app.source.live) {
    // 实时预览可能已经切到下一幕，分类结果旁固定展示实际送入模型的画面。
    $('#recognized').src = 'data:image/jpeg;base64,' + image;
    $('#recognized').hidden = false;
  }
  $('#latency').textContent = result.elapsedMs + ' ms';
  $('#frames').textContent = ++frames + ' 帧';
  if (continuous) {
    completed.push(performance.now());
    if (completed.length > 10) completed.shift();
  }
  $('#fps').textContent = completed.length >= 2
    ? ((completed.length - 1) * 1000 / (completed.at(-1) - completed[0])).toFixed(1) + ' fps' : '—';
  $('#ranking').replaceChildren(...result.scores.slice(0, 3).map(({ key, similarity }) => {
    const label = app.describe(key);
    const row = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = name.title = label;
    const bar = document.createElement('meter');
    bar.min = 0;
    bar.max = 1;
    bar.value = Math.max(0, similarity);
    bar.setAttribute('aria-label', label + '的识别分数');
    const value = document.createElement('b');
    value.textContent = similarity.toFixed(3);
    row.append(name, bar, value, document.createElement('small'));
    return row;
  }));
  applyThreshold();
  const row = document.createElement('tr');
  const thumbnail = document.createElement('button');
  thumbnail.className = 'frame';
  thumbnail.title = '标注 ' + time + ' 的画面';
  const preview = document.createElement('img');
  preview.src = 'data:image/jpeg;base64,' + image;
  preview.alt = thumbnail.title;
  thumbnail.append(preview);
  thumbnail.onclick = () => annotate({ image, labels: result.keys });
  row.insertCell().append(thumbnail);
  for (const value of [time, app.caption(result.keys) || '未知',
    result.scores[0].similarity.toFixed(3), result.elapsedMs + ' ms', duration + ' ms']) {
    row.insertCell().textContent = value;
  }
  const history = $('#history');
  history.prepend(row);
  if (history.children.length > 10) history.lastElementChild.remove();
  $('#empty-list').hidden = true;
  $('.history').hidden = $('#clear-history').hidden = false;
}

async function recognize() {
  if (pending || !app.ready || !app.state.trained || !app.source.count) return;
  const current = session;
  const time = clock.format(Date.now());
  const start = performance.now();
  pending = true;
  app.render();
  try {
    const image = await app.source.frame();
    if (current !== session) return;
    const result = await api({ action: 'predict', image, threshold: Number(threshold.value) });
    if (current !== session) return;
    display(result, image, Math.round(performance.now() - start), time);
    if (continuous) {
      // 上一帧返回后才安排下一次取帧，不追赶错过的采样。
      const wait = 1000 / Number(rate.value) - (performance.now() - start);
      timer = setTimeout(recognize, Math.max(0, wait));
    }
  } catch (error) {
    if (current !== session) return;
    stop();
    notice(error.message, true);
    void app.refresh();
  } finally {
    pending = false;
    app.render();
  }
}

$('#once').onclick = () => {
  notice();
  void recognize();
};
$('#live').onclick = () => {
  if (continuous) {
    stop();
    app.render();
  } else {
    notice();
    continuous = true;
    completed = [];
    void recognize();
  }
};
function annotate(frame) {
  stop();
  app.render();
  app.edit(frame);
}

function clearHistory() {
  reset();
  frames = 0;
  $('#frames').textContent = '0 帧';
  $('#history').replaceChildren();
  $('#empty-list').hidden = false;
  $('.history').hidden = $('#clear-history').hidden = true;
  app.render();
}

threshold.oninput = applyThreshold;
$('#annotate').onclick = () => annotate(last);
$('#clear-history').onclick = clearHistory;
window.addEventListener('pagehide', clearHistory);
