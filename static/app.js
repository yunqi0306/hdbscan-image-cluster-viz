/* HDBSCAN 六步可视化 —— 原生 JS + Canvas，无构建工具、无第三方库 */

const PALETTE = [
  '#4c6ef5', '#12b886', '#e8590c', '#7048e8', '#1098ad',
  '#f59f00', '#d6336c', '#37b24d', '#5f3dc4', '#0c8599',
  '#c92a2a', '#495057',
];
const NOISE = '#b8bfcd';
const ACCENT = '#4c6ef5';

const STEPS = [
  {
    n: 1, short: '核心距离',
    title: '第 1 步 · 核心距离与互达距离',
    sub: '每个点先量一下：离我第 min_samples 近的邻居有多远？',
    note: `<h3>这一步在做什么</h3>
      <p>HDBSCAN 不相信"密度"这种模糊的词，它用两个可计算的量：</p>
      <p><code>核心距离</code> = 一个点到它第 <code>min_samples</code> 个最近邻的距离。稀疏区域的核心距离大，稠密区域的小。</p>
      <p><code>互达距离</code> = max(核心距离<sub>u</sub>, 核心距离<sub>v</sub>, 距离<sub>uv</sub>)。它保证：只要有一个点处在稀疏区域，这条边就自动被拉长。</p>
      <p class="hint">关键效果：噪声点被"推远"了。它不需要被单独标记，距离本身就把它隔离出去——这是 HDBSCAN 相对 DBSCAN 最根本的一步。</p>`,
  },
  {
    n: 2, short: '最小生成树',
    title: '第 2 步 · 互达距离下的最小生成树',
    sub: '把所有点连通、总代价最小，用的代价就是互达距离。',
    note: `<h3>这一步在做什么</h3>
      <p>把每个点当成图的节点，两两之间都有一条边，边长是互达距离，然后取最小生成树（MST）。</p>
      <p>MST 只有 <code>n-1</code> 条边，却保留了全部层次信息：<b>哪些点应该先连起来</b>。</p>
      <p class="hint">注意边长的含义——一条边很长，不是因为它两端离得远，而是因为中间有稀疏带。这正是上一步"互达距离"想要的效果。</p>`,
  },
  {
    n: 3, short: '层次树',
    title: '第 3 步 · 单链接层次聚类树',
    sub: '把 MST 的边从小到大依次接上，就长出一棵二叉树。',
    note: `<h3>这一步在做什么</h3>
      <p>按边长从小到大处理 MST 的边：每接上一条，就可能把两个子簇合并成一个。合并时的高度（距离）记在树上，就得到<b>单链接层次树</b>。</p>
      <p>这棵树和普通层次聚类长得一样，但它是在<b>互达距离</b>上长出来的，所以噪声点从一开始就被隔离在小枝里。</p>
      <p class="hint">问题来了：在哪个高度切一刀，才算"真正的簇"？固定高度切就是 DBSCAN，切不准就全错。下一步给出 HDBSCAN 的答案。</p>`,
  },
  {
    n: 4, short: '凝聚树',
    title: '第 4 步 · 压缩凝聚树与 excess of mass',
    sub: '把树压缩成"每个簇活多长"，再按稳定性挑簇——不切高度，反而让树自己说哪些簇值得留下。',
    note: `<h3>这一步在做什么</h3>
      <p><b>压缩</b>：少于 <code>min_cluster_size</code> 个点的簇不算数，把它们压成散点；纵轴换成 <code>λ = 1/距离</code>，越往下越紧密。</p>
      <p><b>稳定性</b>：一个簇的稳定性 = 它在 λ 轴上"活"了多长 × 每个时刻的成员数。面积越大，越像真的簇。</p>
      <p><b>excess of mass</b>：从下往上比较——如果一个簇的<b>子簇稳定性之和</b>比它自己还大，就放弃这个簇、保留子簇；否则保留它、子簇全部作废。</p>
      <p class="hint">右侧表格里"子树"大于"自身"的那些簇，就是被拆开的；反过来的是被上层吸收的。判定理由直接来自库的源码，不是我的解释。</p>`,
  },
  {
    n: 5, short: '最终结果',
    title: '第 5 步 · 簇、成员概率与离群分数',
    sub: '选中的簇给标签，其余判为噪声；每个点还额外得到一个 GLOSH 离群分数。',
    note: `<h3>这一步在做什么</h3>
      <p><b>成员概率</b>：这个点在自己的簇里有多"核心"。边缘点接近 0，核心点接近 1。</p>
      <p><b>GLOSH 离群分数</b>：只描述"它相对于自己被归属的簇有多孤立"，越接近 1 越离群。它不是概率，也不等于业务异常。</p>
      <p class="hint">噪声（<code>-1</code>）不等于错误：它是"密度不足以构成簇"的诚实结论。点一下右侧的簇可以只看这个簇的点。</p>`,
  },
  {
    n: 6, short: '调参',
    title: '第 6 步 · 参数如何改变结果',
    sub: '拖动滑块，看簇怎么被合并、被拆开、被丢进噪声。',
    note: `<h3>两个参数各自管什么</h3>
      <p><code>min_cluster_size</code>：多小的群体才配叫簇。调大 → 小簇被并进噪声，簇数下降。</p>
      <p><code>min_samples</code>：判断密度时看几个邻居。调大 → 更保守，噪声比例上升，簇边界更紧。</p>
      <p class="hint">演示建议：先把 mcs 拖到很大（比如 200），所有簇塌成噪声；再慢慢拖回来，看簇在哪一个值上"突然出现"。那一刻就是数据里真实的密度尺度。</p>`,
  },
];

const state = {
  examples: [], exampleId: null, space: '2d',
  mcs: 26, ms: 2, payload: null, step: 1,
  selectedCluster: null, hoverIndex: null, busy: false,
  requestSeq: 0, view: null, hitGrid: null, startedAt: 0,
  zoom: { k: 1, tx: 0, ty: 0 },
};

const $ = (id) => document.getElementById(id);
const canvas = $('viz');
const ctx = canvas.getContext('2d');
let sliderTimer = null;

/* ------------------------------------------------------------ 基础工具 */

function dpr() { return Math.min(window.devicePixelRatio || 1, 2); }

function beginCanvas() {
  const ratio = dpr();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { W: w, H: h };
}

function colorOf(label) {
  return label < 0 ? NOISE : PALETTE[label % PALETTE.length];
}

function fmt(value, digits = 3) {
  if (value === null || value === undefined) return '—';
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000) return value.toFixed(0);
  return value.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}

function thumbUrl(index) {
  return `/api/thumb/${encodeURIComponent(state.exampleId)}/${index}`;
}

// hover 时解释"核心距离"这个数是怎么算出来的：到第 min_samples 近邻的距离。
// 再补一句它画成圆是几像素，好把 tooltip 的数字和画布上的圆对上。
function coreSourceRows(p, index) {
  const ms = Math.max(1, p.params.min_samples);
  const rows = [`<div class="tt-sub">到第 ${ms} 近邻的距离（UMAP-2D 空间）</div>`];
  if (state.step === 1 && state.view) {
    const px = p.core_display[index] * state.view.geo.side * state.zoom.k;
    rows.push(`<div class="tt-sub">画成圆的话半径 ${px.toFixed(1)}px</div>`);
  }
  return rows.join('');
}

/* ---- 真实类别（来自示例的目录名，只用于 hover 提示，不参与聚类计算） ---- */

function trueLabelOf(index) {
  const table = state.payload && state.payload.true_labels;
  if (!table || !table.names || !table.names.length) return null;
  return table.names[table.index[index]] ?? null;
}

function mixOf(key) {
  const payload = state.payload;
  if (!payload || !payload.label_mix) return null;
  return payload.label_mix[String(key)] || null;
}

const MIX_LIMIT = 7;

// 簇内类别构成的浮层：鼠标移上去才出现，页面上不占任何位置
function showMix(key, event) {
  const pop = $('mix-pop');
  const mix = mixOf(key);
  if (!mix || !mix.labels.length) { pop.hidden = true; return; }
  const numeric = Number(key);
  const isNoise = numeric === -1;
  const head = isNoise ? NOISE : key === 'all' ? ACCENT : colorOf(numeric);
  const title = key === 'all' ? '全部数据' : isNoise ? '噪声' : `簇 ${key}`;
  const rows = mix.labels.slice(0, MIX_LIMIT).map((item) => `<div class="mix-row">
      <span class="mix-name">${item.name}</span>
      <span class="mix-track"><i class="mix-fill" style="width:${Math.max(2, item.share * 100)}%;background:${head}"></i></span>
      <span class="mix-num">${(item.share * 100).toFixed(0)}% · ${item.count}</span>
    </div>`).join('');
  const rest = mix.labels.length > MIX_LIMIT
    ? `<div class="mix-foot">另有 ${mix.labels.length - MIX_LIMIT} 个类别未列出</div>` : '';
  pop.innerHTML = `<div class="mix-head">${title} · ${mix.n} 张</div>
    <div class="mix-sub">纯度 ${(mix.purity * 100).toFixed(1)}% · 主类 ${mix.labels[0].name}</div>
    ${rows}${rest}`;
  pop.hidden = false;
  pop.dataset.key = String(key);
  placeMix(event);
}

function placeMix(event) {
  const pop = $('mix-pop');
  if (pop.hidden) return;
  const box = pop.getBoundingClientRect();
  const margin = 10;
  // 贴着图例（在画布底部）时向上翻，免得浮层把图例本身盖住
  let x = event.clientX + 16;
  let y = event.clientY + 16;
  if (x + box.width > window.innerWidth - margin) x = event.clientX - box.width - 16;
  if (y + box.height > window.innerHeight - margin) y = event.clientY - box.height - 12;
  pop.style.left = `${Math.max(margin, x)}px`;
  pop.style.top = `${Math.max(margin, y)}px`;
}

function setStatus(text, busy = false) {
  const el = $('status');
  el.textContent = text;
  el.classList.toggle('busy', busy);
}

function showOverlay(text, hint = '') {
  $('overlay').hidden = false;
  $('overlay-text').textContent = text;
  $('overlay-hint').textContent = hint;
}
function hideOverlay() { $('overlay').hidden = true; }

/* ------------------------------------------------------------ 数据加载 */

async function loadExamples() {
  const res = await fetch('/api/examples');
  const data = await res.json();
  state.examples = data.examples;
  const select = $('example-select');
  select.innerHTML = '';
  for (const item of state.examples) {
    const option = document.createElement('option');
    option.value = item.id;
    const mark = item.has_embeddings ? '' : ' · 首次需生成嵌入';
    option.textContent = `${item.name} · ${item.count} 张${mark}`;
    select.appendChild(option);
  }
  const preferred = state.examples.find((x) => x.name.includes('Imagenette') && x.count === 500)
    || state.examples[0];
  if (preferred) {
    state.exampleId = preferred.id;
    select.value = preferred.id;
  }
}

function currentExample() {
  return state.examples.find((x) => x.id === state.exampleId);
}

async function run() {
  if (!state.exampleId || state.busy) return;
  const example = currentExample();
  const seq = ++state.requestSeq;
  state.busy = true;
  const count = example ? example.count : 0;
  setStatus('计算中…', true);
  const needsEmbed = example && !example.has_embeddings;
  showOverlay(needsEmbed ? '首次需要生成 UMAP 嵌入' : '运行 HDBSCAN…',
    needsEmbed ? `这份数据有 ${count} 张，二维和十维嵌入各要算一次，可能几分钟，只做一次。`
      : `${count} 个点，mcs=${state.mcs}，ms=${state.ms}`);
  state.startedAt = performance.now();

  try {
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        example_id: state.exampleId, min_cluster_size: state.mcs,
        min_samples: state.ms, space: state.space,
      }),
    });
    const data = await res.json();
    if (seq !== state.requestSeq) return;           // 已经有更新的请求，丢弃这次结果
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.payload = data;
    if (data.timing.embeddings_computed) {
      const item = currentExample();
      if (item) item.has_embeddings = true;
    }
    syncSliderLimits();
    state.selectedCluster = null;
    render();
    const fit = data.timing.fit_seconds;
    setStatus(`完成 · HDBSCAN ${fit.toFixed(2)}s`);
  } catch (err) {
    if (seq === state.requestSeq) setStatus('出错', false);
    showOverlay('出错了', `${err.message || err}（点一下关闭）`);
    $('overlay').onclick = () => { $('overlay').hidden = true; $('overlay').onclick = null; };
  } finally {
    if (seq === state.requestSeq) {
      state.busy = false;
      hideOverlay();
    }
  }
}

function syncSliderLimits() {
  const p = state.payload;
  if (!p) return;
  const n = p.point_count;
  const mcs = $('mcs-slider'), ms = $('ms-slider');
  mcs.max = Math.max(3, Math.min(2000, n - 1));
  ms.max = Math.max(2, Math.min(400, n - 2));
  mcs.value = state.mcs;
  ms.value = state.ms;
  $('mcs-value').textContent = state.mcs;
  $('ms-value').textContent = state.ms;
}

// 默认参数随数据量走：mcs 是绝对张数，同样的 26 在 500 张上合理，在 3925 张上会碎成几十个簇。
// 比例来自项目里实测过的配置：500→26、3925→200、50000→200（UMAP 空间里更密，不需要按比例放大）。
function defaultsFor(example) {
  const n = example ? example.count : 500;
  if (n <= 1000) return { mcs: Math.max(3, Math.round(n * 0.052)), ms: 2 };
  if (n <= 8000) return { mcs: Math.round(n * 0.051), ms: Math.max(3, Math.round(n * 0.0075)) };
  return { mcs: 200, ms: 30 };
}

function applyDefaults(example) {
  const d = defaultsFor(example);
  state.mcs = d.mcs;
  state.ms = d.ms;
  $('mcs-value').textContent = state.mcs;
  $('ms-value').textContent = state.ms;
  $('mcs-slider').value = state.mcs;
  $('ms-slider').value = state.ms;
}

// 换数据集时把参数压回合法范围，否则从 3925 张切到 500 张会直接报错
function clampParams() {
  const example = currentExample();
  if (!example) return;
  state.mcs = Math.max(2, Math.min(state.mcs, Math.min(2000, example.count - 1)));
  state.ms = Math.max(1, Math.min(state.ms, Math.min(400, example.count - 2)));
  $('mcs-value').textContent = state.mcs;
  $('ms-value').textContent = state.ms;
  $('mcs-slider').value = state.mcs;
  $('ms-slider').value = state.ms;
}

/* ------------------------------------------------------------ 步骤切换 */

function buildStepList() {
  const list = $('step-list');
  list.innerHTML = '';
  STEPS.forEach((step) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `<span class="num">${step.n}</span>${step.short}`;
    button.addEventListener('click', () => gotoStep(step.n));
    li.appendChild(button);
    list.appendChild(li);
  });
}

function gotoStep(n) {
  state.step = Math.max(1, Math.min(STEPS.length, n));
  state.selectedCluster = null;
  render();
}

function render() {
  const p = state.payload;
  const meta = STEPS[state.step - 1];
  $('mix-pop').hidden = true;
  $('mix-pop').dataset.key = '';
  clearHoverLayer();
  document.querySelectorAll('#step-list button').forEach((button, index) => {
    button.classList.toggle('active', index + 1 === state.step);
    button.classList.toggle('done', index + 1 < state.step);
  });
  $('prev-step').disabled = state.step === 1;
  $('next-step').disabled = state.step === STEPS.length;
  $('step-title').textContent = meta.title;
  $('step-subtitle').textContent = meta.sub;
  $('step-note').innerHTML = meta.note;
  if (!p) return;

  $('step-chips').innerHTML = chipsForStep(meta.n, p);
  $('legend').innerHTML = legendForStep(meta.n, p);
  $('run-info').textContent = `${p.example.name} · ${p.space.label} · 嵌入 ${p.timing.embed_seconds}s · `
    + `HDBSCAN ${p.timing.fit_seconds}s`;

  canvas.classList.toggle('static', meta.n === 3 || meta.n === 4);
  canvas.style.cursor = (meta.n === 3 || meta.n === 4)
    ? 'default'
    : state.zoom.k > 1.001 ? 'grab' : 'default';

  // 第 1 步才有"真实半径"可言；10 维模式不画，所以按钮也不出现
  const focusBtn = $('focus-core');
  const canFocus = meta.n === 1;
  focusBtn.hidden = !canFocus;
  if (canFocus) {
    const need = Math.min(40, Math.max(1, 0.17 / Math.max(peakCoreDisplay(p), 1e-9)));
    focusBtn.textContent = state.zoom.k > 1.001
      ? `缩放 ×${state.zoom.k.toFixed(0)} · 回到最大圆`
      : `放大到最大圆（×${need.toFixed(0)}）`;
  }

  if (meta.n === 3) drawDendrogram();
  else if (meta.n === 4) drawCondensed();
  else drawScatter(meta.n);
  buildSidePanel(meta.n, p);
}

/* ------------------------------------------------------------ 散点图 */

function scatterGeometry(W, H) {
  const pad = 18;
  const side = Math.min(W - pad * 2, H - pad * 2);
  const ox = (W - side) / 2;
  const oy = (H - side) / 2;
  return { ox, oy, side };
}

/* ---- 缩放与平移（只作用于散点图：第 1/2/5/6 步） ---- */

function resetZoom() { state.zoom = { k: 1, tx: 0, ty: 0 }; }

// 限制平移范围，保证画布上始终还能看到一部分内容，不会"划丢了"
function clampZoom() {
  const z = state.zoom;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (z.k <= 1.001) { z.k = 1; z.tx = 0; z.ty = 0; return; }
  const geo = scatterGeometry(W, H);
  const pad = 40;
  const x0 = geo.ox * z.k, x1 = (geo.ox + geo.side) * z.k;
  const y0 = geo.oy * z.k, y1 = (geo.oy + geo.side) * z.k;
  z.tx = Math.min(W - pad - x0, Math.max(pad - x1, z.tx));
  z.ty = Math.min(H - pad - y0, Math.max(pad - y1, z.ty));
}

let zoomFrame = 0;
function scheduleRender() {
  if (zoomFrame) return;
  zoomFrame = requestAnimationFrame(() => { zoomFrame = 0; render(); });
}

// 把视角推到"核心距离最大的那个点"，让它那个圆占到画面约三分之一宽。
// 真实半径在 ×1 下常常只有一两个像素，这个按钮是让第 1 步还能被看清的唯一手段。
function peakCoreDisplay(p) {
  if (p._peakCore === undefined) {
    let peak = 0;
    for (let i = 0; i < p.core_display.length; i += 1) {
      if (p.core_display[i] > peak) peak = p.core_display[i];
    }
    p._peakCore = peak;
  }
  return p._peakCore;
}

// 排序后的 core_display（归一化空间的长度），用来算圆的像素直径；每次换载荷只排一次
function sortedCoreDisplay(p) {
  if (!p._sortedCoreDisplay) {
    p._sortedCoreDisplay = Float64Array.from(p.core_display).sort();
  }
  return p._sortedCoreDisplay;
}

function focusLargestCore() {
  const p = state.payload;
  if (!p) return;
  const peak = peakCoreDisplay(p);
  if (peak <= 0) return;
  let best = -1;
  for (let i = 0; i < p.core_display.length; i += 1) {
    if (p.core_display[i] === peak) { best = i; break; }
  }
  if (best < 0) return;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const geo = scatterGeometry(W, H);
  const k = Math.min(40, Math.max(1, 0.17 / peak));
  state.zoom.k = k;
  state.zoom.tx = W / 2 - (geo.ox + p.points[best][0] * geo.side) * k;
  state.zoom.ty = H / 2 - (geo.oy + p.points[best][1] * geo.side) * k;
  clampZoom();
  render();
}

// 以鼠标位置为不动点缩放：滚轮下滚放大、上滚缩小
function zoomAt(mx, my, deltaY) {
  const z = state.zoom;
  const next = Math.min(40, Math.max(1, z.k * Math.exp(-deltaY * 0.0016)));
  if (Math.abs(next - z.k) < 1e-4) return;
  const bx = (mx - z.tx) / z.k;
  const by = (my - z.ty) / z.k;
  z.k = next;
  z.tx = mx - bx * next;
  z.ty = my - by * next;
  clampZoom();
  scheduleRender();
}

function drawScatter(step) {
  const p = state.payload;
  const { W, H } = beginCanvas();
  const geo = scatterGeometry(W, H);
  const zoom = state.zoom;
  const toX = (nx) => (geo.ox + nx * geo.side) * zoom.k + zoom.tx;
  const toY = (ny) => (geo.oy + ny * geo.side) * zoom.k + zoom.ty;
  state.view = { geo, toX, toY, k: zoom.k };

  const points = p.points;
  const labels = p.labels;
  const n = points.length;
  const dimOthers = state.selectedCluster !== null && step === 5;
  const margin = 6;
  const visible = (x, y) => x >= -margin && x <= W + margin && y >= -margin && y <= H + margin;

  // 按颜色分组，避免每个点都切一次 fillStyle
  const groups = new Map();
  for (let i = 0; i < n; i += 1) {
    const key = step === 1 ? 'core' : labels[i];
    let bucket = groups.get(key);
    if (!bucket) { bucket = []; groups.set(key, bucket); }
    bucket.push(i);
  }

  const dot = n > 12000 ? 1.6 : n > 3000 ? 2.2 : 3.2;
  // 放大后点适当变大（最多 1.8 倍），否则散开后每个点只剩一两个像素，看不出簇内密度
  const dotScale = Math.min(1.8, 1 + Math.log2(Math.max(1, zoom.k)) * 0.28);
  // 先画边再画点，避免密集簇内部的边把点盖住
  if (step === 2) drawEdges(p, geo, toX, toY, { W, H });
  for (const [key, bucket] of groups) {
    ctx.beginPath();
    if (key === 'core') {
      // 第 1 步：散点就是散点，固定大小。密度不再用"点的大小"表达——
      // 页面上唯一的几何量是那 3 个真实半径的虚线圆，这样就没有任何东西是"看着像几何、其实不是"。
      const size = dot * dotScale;
      ctx.fillStyle = 'rgba(120,132,158,0.5)';
      for (const i of bucket) {
        const cx = toX(points[i][0]), cy = toY(points[i][1]);
        if (!visible(cx, cy)) continue;
        ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
      }
      continue;
    }
    const isNoise = key < 0;
    ctx.fillStyle = isNoise ? 'rgba(184,191,205,0.55)' : colorOf(key);
    if (dimOthers && state.selectedCluster !== key) ctx.globalAlpha = 0.13;
    const size = (isNoise ? dot * 0.9 : dot) * dotScale;
    for (const i of bucket) {
      const cx = toX(points[i][0]), cy = toY(points[i][1]);
      if (!visible(cx, cy)) continue;
      ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  if (step === 1) drawCoreExamples(p, geo, toX, toY, zoom.k);
  if (step === 5) drawOutlierMarks(p, geo, toX, toY);
  drawZoomHud(W, zoom.k);
  buildHitGrid(p, toX, toY);
}

// 右上角的缩放状态：滚轮缩放、拖动平移、双击复位
function drawZoomHud(W, k) {
  const text = k > 1.001
    ? `缩放 ×${k.toFixed(1)} · 拖动平移 · 双击复位`
    : '滚轮缩放看簇内结构';
  ctx.font = '10.5px ui-monospace, monospace';
  const width = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillRect(W - width - 24, 4, width + 16, 18);
  ctx.fillStyle = k > 1.001 ? '#2f3a52' : '#8b96ab';
  ctx.textAlign = 'right';
  ctx.fillText(text, W - 16, 17);
  ctx.textAlign = 'left';
}

// 在圆心 radius 处找一个点：那就是第 min_samples 近邻，正好落在圆周上。
// 有了它，这条连线就是"半径 = 到第 k 近邻的距离"的自证，不需要解释。
function pointOnCircle(points, index, radius) {
  const x0 = points[index][0], y0 = points[index][1];
  const limit = radius * (1 + 1e-6);
  let best = -1, bestD = -1;
  for (let i = 0; i < points.length; i += 1) {
    if (i === index) continue;
    const d = Math.hypot(points[i][0] - x0, points[i][1] - y0);
    if (d <= limit && d > bestD) { bestD = d; best = i; }
  }
  return best;
}

/* ---- hover 核心距离圆：单独一层透明画布，只画被指的那个点 ----
   放在散点之上、tooltip 之下。重画它不用碰几万个点，所以鼠标划过也不掉帧。 */

function hoverCanvas() {
  const layer = $('hover-layer');
  const ratio = dpr();
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const w = Math.round(W * ratio), h = Math.round(H * ratio);
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const lctx = layer.getContext('2d');
  lctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  lctx.clearRect(0, 0, W, H);
  return lctx;
}

function clearHoverLayer() {
  state.hoverIndex = null;
  const layer = $('hover-layer');
  const lctx = layer.getContext('2d');
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.clearRect(0, 0, layer.width, layer.height);
}

// 第 ms 近邻要在全部点里扫一遍，只在"指到的点变了"时算一次
function hoverNeighbor(p, index) {
  const cache = state.hoverNeighbor;
  if (cache && cache.payload === p && cache.index === index) return cache.point;
  const point = pointOnCircle(p.points, index, p.core_display[index]);
  state.hoverNeighbor = { payload: p, index, point };
  return point;
}

function drawHoverCore(p, index) {
  const lctx = hoverCanvas();
  const view = state.view;
  if (!view) return;
  state.hoverIndex = index;
  const x = view.toX(p.points[index][0]);
  const y = view.toY(p.points[index][1]);
  const r = p.core_display[index] * view.geo.side * view.k;
  const accent = '#1c7ed6';

  // 真实半径的圆：浅色填充让"核心区"是个面，虚线边标出半径
  lctx.beginPath();
  lctx.arc(x, y, r, 0, 6.2832);
  lctx.fillStyle = 'rgba(28,126,214,0.06)';
  lctx.fill();
  lctx.setLineDash([5, 3]);
  lctx.strokeStyle = accent;
  lctx.lineWidth = 1.6;
  lctx.stroke();
  lctx.setLineDash([]);

  // 半径连到第 ms 近邻：这条线的长度就是半径，不需要解释
  const nb = hoverNeighbor(p, index);
  if (nb >= 0) {
    const nx = view.toX(p.points[nb][0]);
    const ny = view.toY(p.points[nb][1]);
    lctx.beginPath();
    lctx.moveTo(x, y);
    lctx.lineTo(nx, ny);
    lctx.strokeStyle = accent;
    lctx.globalAlpha = 0.85;
    lctx.lineWidth = 1.2;
    lctx.stroke();
    lctx.globalAlpha = 1;
    lctx.beginPath();
    lctx.arc(nx, ny, 3.2, 0, 6.2832);
    lctx.fillStyle = accent;
    lctx.fill();
  }

  // 圆心：一个实心点，标出"被指的就是它"
  lctx.beginPath();
  lctx.arc(x, y, 3, 0, 6.2832);
  lctx.fillStyle = accent;
  lctx.fill();
  lctx.beginPath();
  lctx.arc(x, y, 5.5, 0, 6.2832);
  lctx.strokeStyle = accent;
  lctx.lineWidth = 1.1;
  lctx.globalAlpha = 0.55;
  lctx.stroke();
  lctx.globalAlpha = 1;

  // 圆小到屏幕上一两个像素时才写字，告诉用户怎么看清；
  // 数值（核心距离、画成圆几像素）都在 tooltip 里，画布上不重复标 px。
  if (r < 8) {
    const text = `圆只有 ${r.toFixed(1)}px · 滚轮放大`;
    lctx.font = '11px ui-monospace, monospace';
    const tw = lctx.measureText(text).width;
    // 卡片固定在这个点右侧，提示就放左边，别被盖住
    const tx = x - tw - 12 >= 8 ? x - tw - 12 : Math.min(x + 12, canvas.clientWidth - tw - 8);
    const ty = x - tw - 12 >= 8 ? y + 18 : y - 12;
    lctx.lineWidth = 3;
    lctx.strokeStyle = 'rgba(255,255,255,0.95)';
    lctx.strokeText(text, tx, ty);
    lctx.fillStyle = accent;
    lctx.fillText(text, tx, ty);
  }
}


// 第 1 步的 3 个示例圆，半径是真实值：core_display × 画布边长 × 缩放倍数。
function drawCoreExamples(p, geo, toX, toY, zoomK = 1) {
  const core = p.core_display;
  const points = p.points;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const radiusPx = (i) => core[i] * geo.side * zoomK;
  const ms = Math.max(1, p.params.min_samples);

  // 贪心挑 3 个：每轮取"当前画面里核心距离最大、且不与已选圆重叠"的点。
  // 用 3 轮扫描而不是排序，5 万点也不会拖慢每一帧。
  const picked = [];
  for (let slot = 0; slot < 3; slot += 1) {
    let bestI = -1, bestCore = -1;
    for (let i = 0; i < points.length; i += 1) {
      if (core[i] <= bestCore) continue;
      const r = radiusPx(i);
      if (r < 2.2) continue;                       // 屏幕上已经不存在的圆不选
      const cx = toX(points[i][0]), cy = toY(points[i][1]);
      if (cx < 0 || cx > W || cy < 0 || cy > H) continue;
      if (picked.some((o) => Math.hypot(
        cx - toX(points[o][0]), cy - toY(points[o][1])) <= Math.max(r, radiusPx(o)) + 30)) continue;
      bestI = i; bestCore = core[i];
    }
    if (bestI < 0) break;
    picked.push(bestI);
  }

  const palette = ['#c92a2a', '#e8590c', '#37b24d'];
  picked.forEach((index, slot) => {
    const cx = toX(points[index][0]);
    const cy = toY(points[index][1]);
    const r = radiusPx(index);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.2832);
    ctx.strokeStyle = palette[slot];
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    const nb = pointOnCircle(points, index, core[index]);
    if (nb >= 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(toX(points[nb][0]), toY(points[nb][1]));
      ctx.strokeStyle = palette[slot];
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, 6.2832);
    ctx.fillStyle = palette[slot];
    ctx.fill();
    // 标签贴在圆外侧；圆太小时退到点旁边，避免压住圆心。
    // 只写核心距离——像素是显示量，随窗口和缩放变，放 tooltip 里看就行
    ctx.font = '11px ui-monospace, monospace';
    const text = `核心距离 ${fmt(p.core[index])}`;
    const off = Math.max(r * 0.71, 7);
    const tx = Math.min(Math.max(cx + off, 10), W - 90);
    const ty = Math.max(20, Math.min(cy - off, H - 10));
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeText(text, tx, ty);
    ctx.fillStyle = palette[slot];
    ctx.fillText(text, tx, ty);
  });

  ctx.font = '11px ui-monospace, monospace';
  const note = picked.length
    ? `虚线圆＝真实核心距离；细线连到第 ${ms} 近邻，长度就是半径`
    : '当前视野下最大的圆不足 2px，点右下角「放大到最大圆」';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(6, 4, ctx.measureText(note).width + 14, 18);
  ctx.fillStyle = picked.length ? '#6b7488' : '#c92a2a';
  ctx.fillText(note, 13, 17);
}

function drawEdges(p, geo, toX, toY, cull) {
  const edges = p.edges;
  const [wMin, wMax] = p.edge_range;
  const span = Math.max(wMax - wMin, 1e-9);
  const dense = edges.length > 12000;
  // 放大后大部分边落在画面外，用包围盒剔除，省掉整帧的描边开销
  const onScreen = (x1, y1, x2, y2) => {
    if (!cull) return true;
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    return !(maxX < -6 || minX > cull.W + 6 || maxY < -6 || minY > cull.H + 6);
  };
  // 三档颜色：簇内短边浅灰、跨簇中边蓝、稀疏带长边橙。
  // 长边=互达距离被拉长的桥，正是噪声被隔离的地方，必须让它跳出来。
  const styles = [
    { color: 'rgba(160,172,196,0.75)', width: 0.6 },
    { color: 'rgba(90,120,190,0.8)', width: 1.0 },
    { color: 'rgba(232,89,12,0.92)', width: 1.8 },
  ];
  for (let pass = 0; pass < styles.length; pass += 1) {
    ctx.beginPath();
    for (let k = 0; k < edges.length; k += 1) {
      const t = (edges[k][2] - wMin) / span;
      const bucket = t < 0.45 ? 0 : t < 0.8 ? 1 : 2;
      if (bucket !== pass) continue;
      const x1 = toX(p.points[edges[k][0]][0]), y1 = toY(p.points[edges[k][0]][1]);
      const x2 = toX(p.points[edges[k][1]][0]), y2 = toY(p.points[edges[k][1]][1]);
      if (!onScreen(x1, y1, x2, y2)) continue;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = styles[pass].color;
    ctx.lineWidth = dense ? styles[pass].width * 0.7 : styles[pass].width;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawOutlierMarks(p, geo, toX, toY) {
  const scores = p.outlier_scores;
  const top = Array.from(scores.keys())
    .filter((i) => p.labels[i] >= 0)
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, 12);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#d9480f';
  for (const i of top) {
    ctx.beginPath();
    ctx.arc(toX(p.points[i][0]), toY(p.points[i][1]), 6, 0, 6.2832);
    ctx.stroke();
  }
}

/* ------------------------------------------------------------ 命中测试 */

function buildHitGrid(p, toX, toY) {
  const cell = 14;
  const grid = new Map();
  const W = canvas.clientWidth, H = canvas.clientHeight;
  for (let i = 0; i < p.points.length; i += 1) {
    const x = toX(p.points[i][0]);
    const y = toY(p.points[i][1]);
    // 放大后画面外的点不可能被指到，不入网格，省掉大半个循环
    if (x < -cell || x > W + cell || y < -cell || y > H + cell) continue;
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const key = `${gx},${gy}`;
    let bucket = grid.get(key);
    if (!bucket) { bucket = []; grid.set(key, bucket); }
    bucket.push(i);
  }
  state.hitGrid = { grid, cell, toX, toY };
}

function hitTest(mx, my) {
  const g = state.hitGrid;
  if (!g) return null;
  const p = state.payload;
  const gx = Math.floor(mx / g.cell);
  const gy = Math.floor(my / g.cell);
  let best = null, bestDist = 12 * 12;
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const bucket = g.grid.get(`${gx + dx},${gy + dy}`);
      if (!bucket) continue;
      for (const i of bucket) {
        const ddx = g.toX(p.points[i][0]) - mx;
        const ddy = g.toY(p.points[i][1]) - my;
        const dist = ddx * ddx + ddy * ddy;
        if (dist < bestDist) { bestDist = dist; best = i; }
      }
    }
  }
  return best;
}

/* ------------------------------------------------------------ 层次树 */

function drawDendrogram() {
  const p = state.payload;
  const { W, H } = beginCanvas();
  const box = { x: 62, y: 24, w: W - 84, h: H - 62 };
  const n = p.point_count;
  const linkage = p.linkage;
  const maxDist = linkage.length ? linkage[linkage.length - 1][2] : 1;

  // 叶子顺序用后序遍历分配：保证每个子树的叶子连续，
  // 否则每层合并都会横跨整个画面，画出来是一团乱线而不是树。
  const xs = new Float64Array(2 * n - 1);
  let counter = 0;
  const root = n + linkage.length - 1;
  const stack = [[root, 0]];
  while (stack.length) {
    const [node, phase] = stack.pop();
    if (node < n) { xs[node] = counter; counter += 1; continue; }
    const [l, r] = linkage[node - n];
    if (phase === 0) {
      stack.push([node, 1]);
      stack.push([r, 0]);
      stack.push([l, 0]);
    } else {
      xs[node] = (xs[l] + xs[r]) / 2;
    }
  }
  const leafSpan = Math.max(1, counter - 1);
  const toX = (node) => box.x + (xs[node] / leafSpan) * box.w;
  const toY = (dist) => box.y + box.h - (dist / Math.max(maxDist, 1e-9)) * box.h;

  // 轴
  ctx.strokeStyle = '#e3e7ef';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x, box.y);
  ctx.lineTo(box.x, box.y + box.h);
  ctx.lineTo(box.x + box.w, box.y + box.h);
  ctx.stroke();
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillStyle = '#6b7488';
  for (let k = 0; k <= 4; k += 1) {
    const dist = (maxDist * k) / 4;
    const y = toY(dist);
    ctx.beginPath();
    ctx.moveTo(box.x - 4, y);
    ctx.lineTo(box.x, y);
    ctx.stroke();
    ctx.fillText(fmt(dist, 2), 8, y + 3.5);
  }
  ctx.save();
  ctx.translate(16, box.y + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('合并距离', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillText(`叶子 ${n} 个 · 合并 ${linkage.length} 次`, box.x + box.w - 160, box.y + box.h + 18);

  // 树本体
  ctx.strokeStyle = 'rgba(70,84,112,0.55)';
  ctx.lineWidth = n > 20000 ? 0.3 : n > 5000 ? 0.45 : 0.7;
  ctx.beginPath();
  for (let k = 0; k < linkage.length; k += 1) {
    const [l, r, dist] = linkage[k];
    const dl = l < n ? 0 : linkage[l - n][2];
    const dr = r < n ? 0 : linkage[r - n][2];
    const yl = toY(dl), yr = toY(dr), yc = toY(dist);
    const xl = toX(l), xr = toX(r);
    ctx.moveTo(xl, yl);
    ctx.lineTo(xl, yc);
    ctx.lineTo(xr, yc);
    ctx.lineTo(xr, yr);
  }
  ctx.stroke();

  // 每个被选中的簇在"出生高度"处留一条刻度线
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  for (const cluster of p.clusters) {
    if (!cluster.selected || !cluster.birth_lambda) continue;
    const y = toY(1 / cluster.birth_lambda);
    ctx.strokeStyle = colorOf(cluster.label);
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.setLineDash([]);
  state.hitGrid = null;
  state.view = { box };
}

/* ------------------------------------------------------------ 凝聚树 */

function condensedLayout(p) {
  const n = p.point_count;
  const c = p.condensed;
  const maxNode = Math.max(...p.clusters.map((x) => x.node), n);
  const children = new Map();
  for (let i = 0; i < c.child.length; i += 1) {
    let bucket = children.get(c.parent[i]);
    if (!bucket) { bucket = []; children.set(c.parent[i], bucket); }
    bucket.push(c.child[i]);
  }
  const xs = new Float64Array(maxNode + 1);
  const lo = new Float64Array(maxNode + 1);
  const hi = new Float64Array(maxNode + 1);
  const root = Math.min(...p.clusters.map((x) => x.node));
  let order = 0;
  const stack = [[root, 0]];
  while (stack.length) {
    const [node, phase] = stack.pop();
    if (node < n) {
      xs[node] = order; lo[node] = order; hi[node] = order; order += 1;
      continue;
    }
    const kids = children.get(node) || [];
    if (phase === 0) {
      stack.push([node, 1]);
      for (let i = kids.length - 1; i >= 0; i -= 1) stack.push([kids[i], 0]);
    } else {
      let sum = 0, low = Infinity, high = -Infinity;
      for (const kid of kids) {
        sum += xs[kid];
        low = Math.min(low, lo[kid]);
        high = Math.max(high, hi[kid]);
      }
      const count = kids.length || 1;
      xs[node] = sum / count;
      lo[node] = low === Infinity ? xs[node] : low;
      hi[node] = high === -Infinity ? xs[node] : high;
    }
  }
  return { xs, lo, hi, root, leafCount: Math.max(order, 1) };
}

function drawCondensed() {
  const p = state.payload;
  const { W, H } = beginCanvas();
  const box = { x: 62, y: 22, w: W - 84, h: H - 58 };
  const layout = condensedLayout(p);
  // λ 轴只到"最深的那个簇出生位置"：再往下只有逐点脱离，画出来是空的，
  // 而簇结构会全被挤到顶部。这个轴上没有丢信息，因为只画簇节点之间的连接。
  const positive = p.clusters.map((c) => c.birth_lambda).filter((v) => v > 0);
  const birthMax = Math.max(...positive, 1e-6);
  const maxLambda = birthMax * 1.08;
  const toX = (leaf) => box.x + (leaf / Math.max(1, layout.leafCount - 1)) * box.w;
  const toY = (lambda) => box.y + (Math.min(lambda, maxLambda) / maxLambda) * box.h;

  ctx.strokeStyle = '#e3e7ef';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x, box.y);
  ctx.lineTo(box.x, box.y + box.h);
  ctx.stroke();
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillStyle = '#6b7488';
  for (let k = 0; k <= 4; k += 1) {
    const lam = (maxLambda * k) / 4;
    const y = toY(lam);
    ctx.beginPath();
    ctx.moveTo(box.x - 4, y);
    ctx.lineTo(box.x, y);
    ctx.strokeStyle = '#e3e7ef';
    ctx.stroke();
    ctx.fillText(fmt(lam, 2), 8, y + 3.5);
  }
  ctx.save();
  ctx.translate(16, box.y + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('λ = 1/距离（越往下越紧密）', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  const births = new Map();
  for (const cluster of p.clusters) births.set(cluster.node, cluster.birth_lambda || 0);
  const selected = new Set(p.clusters.filter((c) => c.selected).map((c) => c.node));

  // 所有连接线
  ctx.strokeStyle = 'rgba(120,132,158,0.45)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  const rows = p.condensed;
  for (let i = 0; i < rows.child.length; i += 1) {
    const parent = rows.parent[i];
    const child = rows.child[i];
    if (child < p.point_count) continue;
    const x = toX(layout.xs[child]);
    ctx.moveTo(x, toY(births.get(parent) || 0));
    ctx.lineTo(x, toY(rows.lambda[i]));
  }
  ctx.stroke();

  // 每个簇一根横向条，长度 = 成员跨度，被选中的才上色
  const barH = p.point_count > 20000 ? 2 : 4;
  for (const cluster of p.clusters) {
    if (cluster.node < p.point_count) continue;
    const y = toY(cluster.birth_lambda || 0);
    const x0 = toX(layout.lo[cluster.node]);
    const x1 = toX(layout.hi[cluster.node]);
    const isSelected = selected.has(cluster.node);
    ctx.fillStyle = isSelected ? colorOf(cluster.label) : 'rgba(150,160,180,0.4)';
    ctx.fillRect(x0, y - barH / 2, Math.max(2, x1 - x0), isSelected ? barH + 1.5 : barH);
    if (isSelected && x1 - x0 > 62) {
      ctx.font = '10.5px ui-monospace, monospace';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeText(`${cluster.size}`, x1 + 5, y + 3.5);
      ctx.fillStyle = '#3c4458';
      ctx.fillText(`${cluster.size}`, x1 + 5, y + 3.5);
    }
  }
  ctx.fillStyle = '#6b7488';
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillText(`候选簇 ${p.clusters.length - 1} 个 · 选中 ${p.summary.clusters} 个 · 条形长度 = 成员跨度`,
    box.x, box.y + box.h + 20);
  state.hitGrid = null;
  state.view = { box };
}

/* ------------------------------------------------------------ 顶部 chips */

function chipsForStep(step, p) {
  const s = p.summary;
  const chips = [];
  chips.push(`<span class="chip">簇 <strong>${s.clusters}</strong></span>`);
  chips.push(`<span class="chip${s.noise_pct > 0 ? ' warn' : ''}">噪声 <strong>${s.noise}（${s.noise_pct}%）</strong></span>`);
  if (step === 1) chips.push(`<span class="chip">点数 <strong>${p.point_count}</strong></span>`);
  if (step === 2) chips.push(`<span class="chip">MST <strong>${p.edges.length}</strong> 条边</span>`);
  if (step === 4) chips.push(`<span class="chip">候选簇 <strong>${p.clusters.length - 1}</strong></span>`);
  if (step === 6) chips.push(`<span class="chip">mcs <strong>${p.params.min_cluster_size}</strong> / ms <strong>${p.params.min_samples}</strong></span>`);
  return chips.join('');
}

function legendForStep(step, p) {
  if (step === 3 || step === 4) return '';
  if (step === 1) {
    return '<span>虚线圆 = 核心距离（真实半径）</span>'
      + '<span><i style="background:#37b24d"></i>小</span>'
      + '<span><i style="background:#e8590c"></i>中</span>'
      + '<span><i style="background:#c92a2a"></i>大</span>'
      + '<span>细线 = 到第 min_samples 近邻</span>';
  }
  const items = [];
  for (let i = 0; i < p.summary.clusters; i += 1) {
    items.push(`<span class="hoverable" data-mix="${i}"><i style="background:${colorOf(i)}"></i>簇 ${i}</span>`);
  }
  if (p.summary.noise > 0) {
    items.push(`<span class="hoverable" data-mix="-1"><i style="background:${NOISE}"></i>噪声</span>`);
  }
  if (step === 2) {
    items.push('<span><i style="background:#a0acc4"></i>簇内短边' 
      + '</span><span><i style="background:#5a78be"></i>跨簇</span>'
      + '<span><i style="background:#e8590c"></i>稀疏桥（最长）</span>');
  }
  if (step === 5) items.push('<span><i style="background:#fff;border:1.5px solid #d9480f"></i>GLOSH 前 12</span>');
  return items.join('');
}

/* ------------------------------------------------------------ 侧栏内容 */

function buildSidePanel(step, p) {
  const panel = $('side-panel');
  if (step === 1) {
    const core = p.core;
    const sorted = Array.from(core).sort((a, b) => a - b);
    const bins = histogram(sorted, 8);
    // 真实半径换算成像素，方便直接对照画布上的圆
    const side = state.view ? state.view.geo.side : 0;
    const zk = state.view ? state.view.k : 1;
    const disp = sortedCoreDisplay(p);
    const medianDia = disp[disp.length >> 1] * side * zk * 2;
    const maxDia = disp[disp.length - 1] * side * zk * 2;
    const geoRow = `<dt>屏幕直径</dt><dd>中位 ${medianDia.toFixed(1)} px · 最大 ${maxDia.toFixed(0)} px</dd>`;
    const geoHint = maxDia < 4
      ? '<p class="hint">这个尺度下最大的圆也只有几个像素。点画布右下角「放大到最大圆」，会直接推到能看清的位置。</p>'
      : '';
    panel.innerHTML = `<h3>核心距离分布</h3><div class="bars">${bins.map(([lo, hi, count]) => `
      <div class="bar-row"><span>${fmt(lo, 2)}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${(count / Math.max(...bins.map((b) => b[2]))) * 100}%"></span></span>
        <span>${count}</span></div>`).join('')}</div>
      <dl class="kv" style="margin-top:12px">
        <dt>最小</dt><dd>${fmt(sorted[0])}</dd>
        <dt>中位数</dt><dd>${fmt(sorted[Math.floor(sorted.length / 2)])}</dd>
        <dt>最大</dt><dd>${fmt(sorted[sorted.length - 1])}</dd>
        <dt>min_samples</dt><dd>${p.params.min_samples}</dd>
        ${geoRow}
      </dl>${geoHint}`;
  } else if (step === 2) {
    const [lo, hi] = p.edge_range;
    panel.innerHTML = `<h3>最小生成树</h3>
      <dl class="kv">
        <dt>边数</dt><dd>${p.edges.length}</dd>
        <dt>最短互达距离</dt><dd>${fmt(lo)}</dd>
        <dt>最长互达距离</dt><dd>${fmt(hi)}</dd>
        <dt>校验</dt><dd>偏差 ${p.checks.mreach_vs_mst_max_error.toExponential(1)}</dd>
      </dl>
      <p class="hint">最长的那条边就是整棵树的"入口"，它的长度决定了 -1 噪声点的分数线。</p>`;
  } else if (step === 3) {
    const maxDist = p.linkage.length ? p.linkage[p.linkage.length - 1][2] : 0;
    const births = p.clusters.filter((c) => c.selected && c.birth_lambda)
      .map((c) => 1 / c.birth_lambda).sort((a, b) => a - b);
    panel.innerHTML = `<h3>层次树</h3>
      <dl class="kv">
        <dt>叶子</dt><dd>${p.point_count}</dd>
        <dt>合并次数</dt><dd>${p.linkage.length}</dd>
        <dt>树高（最长边）</dt><dd>${fmt(maxDist)}</dd>
        <dt>簇出生高度</dt><dd>${births.length ? `${fmt(births[0])} ~ ${fmt(births[births.length - 1])}` : '—'}</dd>
      </dl>
      <p class="hint">虚线是每个被选中簇"出生"的高度。注意它们散落在不同高度——这正说明固定高度切一刀是不够的。</p>`;
  } else if (step === 4) {
    const rows = p.clusters
      .filter((c) => c.node >= p.point_count)
      .sort((a, b) => b.size - a.size)
      .map((c) => {
        const tag = c.selected
          ? '<span class="tag ok">选中</span>'
          : c.decision === 'merged_into_children'
            ? '<span class="tag no">拆开</span>'
            : '<span class="tag">吸收</span>';
        return `<tr class="${c.selected ? 'selected' : ''}">
          <td>${c.node}${c.selected ? ` · 簇${c.label}` : ''}</td>
          <td>${c.size}</td><td>${fmt(c.own_stability, 1)}</td>
          <td>${fmt(c.subtree_stability, 1)}</td><td>${tag}</td></tr>`;
      }).join('');
    panel.innerHTML = `<h3>候选簇与判决</h3>
      <table class="mini"><thead><tr><th>节点</th><th>张数</th><th>自身</th><th>子树</th><th>判决</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <p class="hint" style="margin-top:10px">"子树 &gt; 自身"的簇会被拆成子簇，这就是 excess of mass 的全部逻辑。</p>`;
  } else if (step === 5) {
    const sel = state.selectedCluster;
    const rows = p.clusters.filter((c) => c.selected)
      .sort((a, b) => a.label - b.label)
      .map((c) => `<tr class="clickable ${sel === c.label ? 'selected' : ''}" data-label="${c.label}" data-mix="${c.label}">
        <td><span class="tag" style="border-color:${colorOf(c.label)};color:${colorOf(c.label)}">簇 ${c.label}</span></td>
        <td>${c.size}</td><td>${fmt(c.effective_stability, 1)}</td></tr>`).join('');
    let detail = '';
    if (sel !== null) {
      const cluster = p.clusters.find((c) => c.label === sel);
      const exemplar = p.exemplars[sel];
      const members = [];
      for (let i = 0; i < p.labels.length && members.length < 8; i += 1) {
        if (p.labels[i] === sel) members.push(i);
      }
      detail = `<h3 style="margin-top:14px">簇 ${sel} 的样子</h3>
        ${exemplar !== undefined ? `<img src="${thumbUrl(exemplar)}" style="width:100%;border-radius:8px;border:1px solid var(--line)">` : ''}
        <dl class="kv" style="margin-top:8px">
          <dt>成员</dt><dd>${cluster ? cluster.size : '—'} 张</dd>
          <dt>稳定性</dt><dd>${cluster ? fmt(cluster.effective_stability, 1) : '—'}</dd>
          <dt>代表图编号</dt><dd>${exemplar ?? '—'}</dd>
        </dl>`;
    }
    const topOutliers = Array.from(p.outlier_scores.keys())
      .filter((i) => p.labels[i] >= 0)
      .sort((a, b) => p.outlier_scores[b] - p.outlier_scores[a])
      .slice(0, 8);
    const outlierThumbs = topOutliers.map((i) => `<figure>
        <img src="${thumbUrl(i)}" loading="lazy" title="GLOSH ${fmt(p.outlier_scores[i])}">
        <figcaption>${fmt(p.outlier_scores[i], 2)}</figcaption></figure>`).join('');
    panel.innerHTML = `<h3>簇（按标签）</h3>
      <table class="mini"><thead><tr><th>簇</th><th>张数</th><th>稳定性</th></tr></thead><tbody>${rows}</tbody></table>
      ${detail}
      <h3 style="margin-top:14px">GLOSH 最高的 8 张</h3>
      <div class="thumbs">${outlierThumbs}</div>
      <p class="hint" style="margin-top:8px">点表格里的簇可以只看这一簇；圈出来的点是簇内最孤立的成员。</p>`;
    panel.querySelectorAll('tr[data-label]').forEach((row) => {
      row.addEventListener('click', () => {
        const label = Number(row.dataset.label);
        state.selectedCluster = state.selectedCluster === label ? null : label;
        render();
      });
    });
  } else {
    const s = p.summary;
    panel.innerHTML = `<h3>当前参数下的结果</h3>
      <dl class="kv">
        <dt>min_cluster_size</dt><dd>${p.params.min_cluster_size}</dd>
        <dt>min_samples</dt><dd>${p.params.min_samples}</dd>
        <dt>簇数</dt><dd>${s.clusters}</dd>
        <dt>噪声</dt><dd>${s.noise}（${s.noise_pct}%）</dd>
        <dt>最大簇</dt><dd>${Math.max(0, ...Object.values(s.sizes))}</dd>
        <dt>MST</dt><dd>${p.params.approx_mst ? '近似' : '精确'}</dd>
      </dl>
      <p class="hint">${
        p.point_count > 20000
          ? `这份数据有 ${p.point_count} 个点，重算一次约 ${Math.max(1, Math.round(p.timing.fit_seconds))} 秒，所以滑块改成"松开才重算"。`
          : '拖动滑块会立刻重算；簇的突然出现和消失，就是数据里的密度尺度。'
      }</p>`;
  }
}

function histogram(sortedValues, binCount) {
  const min = sortedValues[0];
  const max = sortedValues[sortedValues.length - 1];
  const width = (max - min) / binCount || 1;
  const bins = Array.from({ length: binCount }, (_, i) => [min + i * width, min + (i + 1) * width, 0]);
  for (const value of sortedValues) {
    const index = Math.min(binCount - 1, Math.floor((value - min) / width));
    bins[index][2] += 1;
  }
  return bins;
}

/* ------------------------------------------------------------ 交互 */

function bindEvents() {
  let drag = null;

  $('example-select').addEventListener('change', (event) => {
    state.exampleId = event.target.value;
    state.selectedCluster = null;
    resetZoom();
    applyDefaults(currentExample());
    run();
  });

  const mcs = $('mcs-slider'), ms = $('ms-slider');
  const bigData = () => state.payload && state.payload.point_count > 20000;
  const onInput = (which) => {
    state[which] = Number(which === 'mcs' ? mcs.value : ms.value);
    $(which === 'mcs' ? 'mcs-value' : 'ms-value').textContent = state[which];
    if (bigData()) return;                    // 大数据集等松开滑块
    clearTimeout(sliderTimer);
    sliderTimer = setTimeout(run, 160);
  };
  mcs.addEventListener('input', () => onInput('mcs'));
  ms.addEventListener('input', () => onInput('ms'));
  mcs.addEventListener('change', () => { state.mcs = Number(mcs.value); run(); });
  ms.addEventListener('change', () => { state.ms = Number(ms.value); run(); });

  $('prev-step').addEventListener('click', () => gotoStep(state.step - 1));
  $('next-step').addEventListener('click', () => gotoStep(state.step + 1));
  window.addEventListener('keydown', (event) => {
    if (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT') return;
    if (event.key === 'ArrowRight') gotoStep(state.step + 1);
    if (event.key === 'ArrowLeft') gotoStep(state.step - 1);
  });

  canvas.addEventListener('mousemove', (event) => {
    const tooltip = $('tooltip');
    if (drag || !state.payload || state.step === 3 || state.step === 4) {
      tooltip.hidden = true;
      clearHoverLayer();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const index = hitTest(event.clientX - rect.left, event.clientY - rect.top);
    if (index === null) {
      tooltip.hidden = true;
      clearHoverLayer();
      return;
    }
    const p = state.payload;
    // 指到新点才重画那一层：找第 ms 近邻要扫全部点，同一个点上来回晃不用重算
    if (state.hoverIndex !== index) drawHoverCore(p, index);
    const label = p.labels[index];
    const truth = trueLabelOf(index);
    const mix = label >= 0 ? mixOf(label) : null;
    tooltip.hidden = false;
    tooltip.innerHTML = `<img src="${thumbUrl(index)}" alt="">
      <div>#${index} · ${label < 0 ? '噪声' : `簇 ${label}`}</div>
      ${truth ? `<div>真实标签 ${truth}</div>` : ''}
      ${mix ? `<div>本簇纯度 ${(mix.purity * 100).toFixed(0)}% · ${mix.labels[0].name}</div>` : ''}
      <div class="tt-key">核心距离 <b>${fmt(p.core[index], 4)}</b></div>
      ${coreSourceRows(p, index)}
      <div>成员概率 ${fmt(p.probabilities[index], 2)}</div>
      <div>GLOSH ${fmt(p.outlier_scores[index], 2)}</div>`;
    // 卡片让开这个点的核心距离圆，否则一 hover 就把要看的圆整个盖住
    const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    const mx = event.clientX - rect.left, my = event.clientY - rect.top;
    const rPx = state.view ? p.core_display[index] * state.view.geo.side * state.zoom.k : 0;
    const gap = rPx > 40 ? Math.min(rPx + 18, 300) : 18;
    let left = mx + gap;
    if (left + tw > rect.width - 8) left = mx - gap - tw;
    tooltip.style.left = `${Math.max(6, Math.min(left, rect.width - tw - 8))}px`;
    tooltip.style.top = `${Math.max(6, Math.min(my - th / 2, rect.height - th - 8))}px`;
  });
  canvas.addEventListener('mouseleave', () => {
    $('tooltip').hidden = true;
    clearHoverLayer();
  });

  // ---- 缩放：滚轮以鼠标为不动点，按住拖动平移，双击复位
  const zoomable = () => state.payload && state.step !== 3 && state.step !== 4;
  canvas.addEventListener('wheel', (event) => {
    if (!zoomable()) return;
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, event.deltaY);
    $('tooltip').hidden = true;
    clearHoverLayer();
  }, { passive: false });

  canvas.addEventListener('mousedown', (event) => {
    if (!zoomable() || state.zoom.k <= 1.001 || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, tx: state.zoom.tx, ty: state.zoom.ty };
    canvas.style.cursor = 'grabbing';
    $('tooltip').hidden = true;
    clearHoverLayer();
    event.preventDefault();                       // 拖动时不要选中文字/拖出图片
  });
  window.addEventListener('mousemove', (event) => {
    if (!drag) return;
    state.zoom.tx = drag.tx + (event.clientX - drag.x);
    state.zoom.ty = drag.ty + (event.clientY - drag.y);
    clampZoom();
    scheduleRender();
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    drag = null;
    canvas.style.cursor = state.zoom.k > 1.001 ? 'grab' : 'default';
  });
  canvas.addEventListener('dblclick', () => {
    if (!zoomable() || state.zoom.k <= 1.001) return;
    resetZoom();
    render();
  });
  $('focus-core').addEventListener('click', () => { focusLargestCore(); });

  // 簇的类别构成：图例和侧栏表格里带 data-mix 的元素，hover 才显示
  for (const host of [$('legend'), $('side-panel')]) {
    host.addEventListener('mouseover', (event) => {
      const target = event.target.closest('[data-mix]');
      if (!target) { $('mix-pop').hidden = true; return; }
      if ($('mix-pop').dataset.key === target.dataset.mix) placeMix(event);
      else showMix(target.dataset.mix, event);
    });
    host.addEventListener('mousemove', (event) => {
      if (!$('mix-pop').hidden) placeMix(event);
    });
    host.addEventListener('mouseleave', () => { $('mix-pop').hidden = true; });
  }
  window.addEventListener('scroll', () => { $('mix-pop').hidden = true; }, true);

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!state.payload) return;
      clampZoom();                              // 画布尺寸变了，偏移量要重新夹紧
      render();
    }, 120);
  });
}

/* ------------------------------------------------------------ 启动 */

async function boot() {
  buildStepList();
  bindEvents();
  const params = new URLSearchParams(location.search);
  // 支持 ?step=4&mcs=26&ms=2&example=xxx，方便演示时直接打开到某一步
  try {
    await loadExamples();
  } catch (err) {
    showOverlay('无法连接后端', '请确认 python server.py 还在运行');
    return;
  }
  if (!state.examples.length) {
    showOverlay('没有可用示例', '先在终端运行 python main.py extract 生成一个示例');
    return;
  }
  const wantedExample = params.get('example');
  if (wantedExample && state.examples.some((x) => x.id === wantedExample)) {
    state.exampleId = wantedExample;
    $('example-select').value = wantedExample;
  }
  const example = currentExample();
  applyDefaults(example);
  if (params.get('mcs')) state.mcs = Number(params.get('mcs'));
  if (params.get('ms')) state.ms = Number(params.get('ms'));
  clampParams();
  syncSliderLimits();
  await run();
  const wantedStep = Number(params.get('step'));
  if (Number.isFinite(wantedStep) && wantedStep >= 1) gotoStep(wantedStep);
}

boot();
