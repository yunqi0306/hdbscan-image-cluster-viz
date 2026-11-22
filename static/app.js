/* HDBSCAN 六步可视化 —— 原生 JS + Canvas，无构建工具、无第三方库 */

const PALETTE = [
  '#4c6ef5', '#12b886', '#e8590c', '#7048e8', '#1098ad',
  '#f59f00', '#d6336c', '#37b24d', '#5f3dc4', '#0c8599',
  '#c92a2a', '#495057',
];
const NOISE = '#b8bfcd';
const ACCENT = '#4c6ef5';

// 每一步开头先说清"算法此刻手里有什么"。答辩最容易被追问的就是这条边界：
// 第 2 步画面上不该出现任何只有第 4/5 步才知道的信息。
const K = (yes, no) => `<p class="known"><span class="k-yes">此刻已知</span>${yes}`
  + `<span class="k-no">还不知道</span>${no}</p>`;

const STEPS = [
  {
    n: 1, short: '核心距离',
    title: '第 1 步 · 核心距离与互达距离',
    sub: '每个点先量一下：离我第 min_samples 近的邻居有多远？',
    note: K('每个点到它第 <code>min_samples</code> 近邻的距离（核心距离），以及由它推出的互达距离',
      '哪些点该算一类——这一步完全不谈簇') + `<h3>这一步在做什么</h3>
      <p>HDBSCAN 不相信"密度"这种模糊的词，它用两个可计算的量：</p>
      <p><code>核心距离</code> = 一个点到它第 <code>min_samples</code> 个最近邻的距离。稀疏区域的核心距离大，稠密区域的小。</p>
      <p><code>互达距离</code> = max(核心距离<sub>u</sub>, 核心距离<sub>v</sub>, 距离<sub>uv</sub>)。它保证：只要有一个点处在稀疏区域，这条边就自动被拉长。</p>
      <p class="hint">关键效果：噪声点被"推远"了。它不需要被单独标记，距离本身就把它隔离出去——这是 HDBSCAN 相对 DBSCAN 最根本的一步。</p>`,
  },
  {
    n: 2, short: '最小生成树',
    title: '第 2 步 · 互达距离下的最小生成树',
    sub: '把所有点连通、总代价最小，用的代价就是互达距离。',
    note: K('任意两点的互达距离，和一棵把全部点连起来的树',
      '哪些点算一个簇——树只说明"谁先跟谁连"') + `<h3>这一步在做什么</h3>
      <p>把每个点当成图的节点，两两之间都有一条边，边长是互达距离，然后取最小生成树（MST）。</p>
      <p>MST 只有 <code>n-1</code> 条边，却保留了全部层次信息：<b>哪些点应该先连起来</b>。</p>
      <p class="hint">按右下角的播放键，树会按边长从小到大长出来——这就是建树的真实顺序。暂停时青色圈出的两个点，就是下一条边要连的两端。左上角同时给出当前边权 <code>w</code>、<code>λ=1/w</code> 和剩余连通分量数。</p>
      <p class="hint">注意边长的含义——一条边很长，不是因为它两端离得远，而是因为中间有稀疏带。这正是上一步"互达距离"想要的效果。</p>
      <p class="hint">画面进来时一条边都没连：算法此刻也只走到这里，还不知道有几个簇，所以点一律是灰的。想看最终簇色，点右上角「回看」——那只是把第 5 步的答案借来对照。</p>`,
  },
  {
    n: 3, short: '层次树',
    title: '第 3 步 · 单链接层次聚类树',
    sub: '把 MST 的边从小到大依次接上，就长出一棵二叉树。',
    note: K('完整的合并顺序，和每一次合并的高度',
      '哪个高度该留下——固定高度切一刀就是 DBSCAN，而切不准就全错') + `<h3>这一步在做什么</h3>
      <p>按边长从小到大处理 MST 的边：每接上一条，就可能把两个子簇合并成一个。合并时的高度（距离）记在树上，就得到<b>单链接层次树</b>。</p>
      <p>这棵树和普通层次聚类长得一样，但它是在<b>互达距离</b>上长出来的，所以噪声点从一开始就被隔离在小枝里。</p>
      <p class="hint">问题来了：在哪个高度切一刀，才算"真正的簇"？固定高度切就是 DBSCAN，切不准就全错。下一步给出 HDBSCAN 的答案。</p>`,
  },
  {
    n: 4, short: '凝聚树',
    title: '第 4 步 · 压缩凝聚树与 excess of mass',
    sub: '把树压缩成"每个簇活多长"，再按稳定性挑簇——不切高度，反而让树自己说哪些簇值得留下。',
    note: K('每个候选簇活多长（λ 区间），以及它的稳定性面积',
      '该保留父还是保留子——excess of mass 正在这一步算') + `<h3>这一步在做什么</h3>
      <p><b>压缩</b>：少于 <code>min_cluster_size</code> 个点的簇不算数，把它们压成散点；纵轴换成 <code>λ = 1/距离</code>，越往下越紧密。</p>
      <p><b>稳定性</b>：一个簇的稳定性 = 它在 λ 轴上"活"了多长 × 每个时刻的成员数。面积越大，越像真的簇。</p>
      <p><b>excess of mass</b>：从下往上比较——如果一个簇的<b>子簇稳定性之和</b>比它自己还大，就放弃这个簇、保留子簇；否则保留它、子簇全部作废。</p>
      <p class="hint">右侧表格里"子树"大于"自身"的那些簇，就是被拆开的；反过来的是被上层吸收的。判定理由直接来自库的源码，不是我的解释。</p>`,
  },
  {
    n: 5, short: '最终结果',
    title: '第 5 步 · 簇、成员概率与离群分数',
    sub: '选中的簇给标签，其余判为噪声；每个点还额外得到一个 GLOSH 离群分数。',
    note: K('选中的簇、每个点的标签、成员概率与 GLOSH',
      '这些簇在你的业务里意味着什么——那是人的判断，算法只负责判定"密度上成立"') + `<h3>这一步在做什么</h3>
      <p><b>成员概率</b>：这个点在自己的簇里有多"核心"。边缘点接近 0，核心点接近 1。</p>
      <p><b>GLOSH 离群分数</b>：只描述"它相对于自己被归属的簇有多孤立"，越接近 1 越离群。它不是概率，也不等于业务异常。</p>
      <p class="hint">噪声（<code>-1</code>）不等于错误：它是"密度不足以构成簇"的诚实结论。点一下右侧的簇可以只看这个簇的点。</p>`,
  },
  {
    n: 6, short: '调参',
    title: '第 6 步 · 参数如何改变结果',
    sub: '拖动滑块，看簇怎么被合并、被拆开、被丢进噪声。',
    note: K('两个参数各自控制什么',
      '哪个参数值最合适——没有标准答案，只有代价取舍') + `<h3>两个参数各自管什么</h3>
      <p><code>min_cluster_size</code>：多小的群体才配叫簇。调大 → 小簇被并进噪声，簇数下降。</p>
      <p><code>min_samples</code>：判断密度时看几个邻居。调大 → 更保守，噪声比例上升，簇边界更紧。</p>
      <p class="hint">演示建议：先把 mcs 拖到很大（比如 200），所有簇塌成噪声；再慢慢拖回来，看簇在哪一个值上"突然出现"。那一刻就是数据里真实的密度尺度。</p>`,
  },
];

const state = {
  examples: [], exampleId: null, space: '2d',
  mcs: 26, ms: 2, payload: null, step: 1,
  selectedCluster: null, hoverIndex: null, busy: false,
  requestSeq: 0, runId: 0, view: null, hitGrid: null, startedAt: 0,
  zoom: { k: 1, tx: 0, ty: 0 },
  showFinalColors: false,   // 第 2 步：是否把第 5 步的簇色借来回看（默认关闭）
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
    state.runId += 1;
    if (data.timing.embeddings_computed) {
      const item = currentExample();
      if (item) item.has_embeddings = true;
    }
    syncSliderLimits();
    state.selectedCluster = null;
    state.showFinalColors = false;
    if (state.step === 2) animEnter();      // 换了数据/参数：边数变了，动画回到完整树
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
  // 离开第 2 步时先收起生长动画的控制条；再回来还在原来的进度上
  if (state.step === 2) animEnter();
  else animLeave();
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
  if (!p) { syncAnimUi(); return; }

  $('step-chips').innerHTML = chipsForStep(meta.n, p);
  $('legend').innerHTML = legendForStep(meta.n, p);
  refreshLegendH();
  // 「回看」只属于第 2 步：其余步骤的颜色本来就是那一步算出来的，不需要借
  const reveal = $('reveal-colors');
  reveal.hidden = meta.n !== 2;
  reveal.classList.toggle('on', state.showFinalColors);
  reveal.textContent = state.showFinalColors ? '回看中：按最终簇上色' : '回看：按最终簇上色';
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
  syncAnimUi();
}

/* ------------------------------------------------------------ 散点图 */

// 绘图区：底部要让出图例（约 22px）和播放控制条（约 32px）的高度——
// 这两块是浮在画布上的，留 18px 的话，点云最下面一排会被压在它们下面，看着像被切掉了。
function scatterGeometry(W, H) {
  const padX = 18, padTop = 14, padBottom = 52;
  const side = Math.max(40, Math.min(W - padX * 2, H - padTop - padBottom));
  const ox = (W - side) / 2;
  const oy = padTop + (H - padTop - padBottom - side) / 2;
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

// 把点画到任意一层画布上（主画布，或动画用的离屏点层）。
// 按颜色分组后一次性 fill，避免每个点都切一次 fillStyle。
// 第 2 步时算法还不知道有几个簇：点的颜色、簇号、成员概率、GLOSH 都是第 4/5 步的产物。
// 只有手动打开"回看"开关，才允许把它们借到第 2 步来用；其余步骤的标签都是那一步自己的结果。
function clustersRevealed(step) {
  if (step === 2) return state.showFinalColors;   // 借第 5 步的答案回看，需手动打开
  return step >= 4;                                // 第 4 步选完才存在"簇"这个东西
}

function paintDots(g, p, step, toX, toY, W, H, ratio) {
  if (ratio) g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const points = p.points;
  const labels = p.labels;
  const n = points.length;
  const dimOthers = state.selectedCluster !== null && step === 5;
  const margin = 6;
  const visible = (x, y) => x >= -margin && x <= W + margin && y >= -margin && y <= H + margin;

  const groups = new Map();
  for (let i = 0; i < n; i += 1) {
    const key = step === 1 || !clustersRevealed(step) ? 'core' : labels[i];
    let bucket = groups.get(key);
    if (!bucket) { bucket = []; groups.set(key, bucket); }
    bucket.push(i);
  }

  const dot = n > 12000 ? 1.6 : n > 3000 ? 2.2 : 3.2;
  // 放大后点适当变大（最多 1.8 倍），否则散开后每个点只剩一两个像素，看不出簇内密度
  const dotScale = Math.min(1.8, 1 + Math.log2(Math.max(1, state.zoom.k)) * 0.28);

  for (const [key, bucket] of groups) {
    g.beginPath();
    if (key === 'core') {
      // 第 1 步：散点就是散点，固定大小。密度不再用"点的大小"表达——
      // 页面上唯一的几何量是那 3 个真实半径的虚线圆，这样就没有任何东西是"看着像几何、其实不是"。
      // 第 2 步：点不携带任何信息，画浅一点、小一点，正在长出来的深色边才显出来。
      const idle = step === 2;
      const size = dot * dotScale * (idle ? 0.84 : 1);
      g.fillStyle = idle ? 'rgba(168,177,196,0.45)' : 'rgba(120,132,158,0.5)';
      for (const i of bucket) {
        const cx = toX(points[i][0]), cy = toY(points[i][1]);
        if (!visible(cx, cy)) continue;
        g.fillRect(cx - size / 2, cy - size / 2, size, size);
      }
      continue;
    }
    const isNoise = key < 0;
    g.fillStyle = isNoise ? 'rgba(184,191,205,0.55)' : colorOf(key);
    if (dimOthers && state.selectedCluster !== key) g.globalAlpha = 0.13;
    const size = (isNoise ? dot * 0.9 : dot) * dotScale;
    for (const i of bucket) {
      const cx = toX(points[i][0]), cy = toY(points[i][1]);
      if (!visible(cx, cy)) continue;
      g.fillRect(cx - size / 2, cy - size / 2, size, size);
    }
    g.globalAlpha = 1;
  }
}

function drawScatter(step) {
  const p = state.payload;
  const { W, H } = beginCanvas();
  const geo = scatterGeometry(W, H);
  const zoom = state.zoom;
  const toX = (nx) => (geo.ox + nx * geo.side) * zoom.k + zoom.tx;
  const toY = (ny) => (geo.oy + ny * geo.side) * zoom.k + zoom.ty;
  state.view = { geo, toX, toY, k: zoom.k };

  if (step === 2 && anim.active) {
    // 生长动画：边与点各有一层离屏画布。已连的边只追加不重画，
    // 坐标一变（缩放/平移）才整层重建，5 万条边也能逐帧播。
    // 顺序是"点在下、边在上"：UMAP 里簇内点挨得极近，边画在点下面会整条被盖住，
    // 那这棵树就白长给你看了。
    const key = `${W}x${H}|${zoom.k}|${zoom.tx}|${zoom.ty}`;
    // 点层缓存要带上"是否回看"：否则一点开关，贴出来的还是那张灰点缓存
    const dotKey = `${key}|${state.showFinalColors ? 'c' : 'g'}`;
    const upto = Math.min(anim.total, Math.floor(anim.idx));
    ctx.drawImage(animDotLayer(p, step, toX, toY, W, H, dotKey), 0, 0, W, H);
    ctx.drawImage(animEdgeLayer(p, toX, toY, W, H, key, upto), 0, 0, W, H);
    drawAnimTail(p, toX, toY);
    drawAnimPending(p, toX, toY, geo, zoom.k);
  } else if (step === 2) {
    // 边画在点上面：UMAP 的簇内点几乎贴在一起，边在下面会整条被盖掉
    paintDots(ctx, p, step, toX, toY, W, H);
    drawEdges(p, geo, toX, toY, { W, H, bold: true });
  } else {
    paintDots(ctx, p, step, toX, toY, W, H);
  }

  if (step === 1) drawCoreExamples(p, geo, toX, toY, zoom.k);
  if (step === 5) drawOutlierMarks(p, geo, toX, toY);
  drawAnimHud(W, H, p);
  drawZoomHud(W, zoom.k);
  drawNavigator(p, W, H, geo, zoom);
  buildHitGrid(p, toX, toY);
}

// 右上角的缩放状态：滚轮缩放、拖动平移、双击复位
function drawZoomHud(W, k) {
  const text = k > 1.001
    ? `缩放 ×${k.toFixed(1)} · 拖动 / 缩略图 · 双击复位`
    : '滚轮缩放看簇内结构';
  ctx.font = '10.5px ui-monospace, monospace';
  const width = ctx.measureText(text).width;
  // 第 2 步右上角有「回看」按钮（top:12 高约 26），这行提示要整行让开，否则会被按钮压住
  const top = state.step === 2 ? 44 : 4;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillRect(W - width - 24, top, width + 16, 18);
  ctx.fillStyle = k > 1.001 ? '#2f3a52' : '#8b96ab';
  ctx.textAlign = 'right';
  ctx.fillText(text, W - 16, top + 13);
  ctx.textAlign = 'left';
}

/* ---- 缩略导航图：整片点云的俯视图 + 当前视野框 ----
   放大之后一个视野只有数据方框的 1/40，靠拖动平移要走几十屏才够到底部，
   画面上还看不到自己走到哪了。这张小图同时回答两个问题：我在哪、怎么跳过去。 */

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

// 卡片位置固定在左下角、图例上方；缩放 ×1 时不需要它，所以只在放大后出现
// （图例高度只在每次 render 里量一次，别让 mousemove 每次都触发排版）
let legendH = 22;
function refreshLegendH() {
  const el = $('legend');
  legendH = el && !el.hidden ? el.offsetHeight : 22;
}

function navBox(W, H) {
  const side = Math.max(92, Math.min(132, Math.round(Math.min(W, H) * 0.22)));
  const w = side + 16;
  const h = side + 40;                       // 留出底部两行说明文字
  return { x: 14, y: H - 12 - legendH - 8 - h, w, h, side };
}

function navInner(box) {
  return { x: box.x + 8, y: box.y + 8, side: box.side };
}

// 缩略点云只和"点位 + 尺寸"有关，画一次存起来，之后每帧只贴图
function overviewBitmap(p, side) {
  const ratio = dpr();
  const px = Math.max(1, Math.round(side * ratio));
  if (p._navBitmap && p._navBitmap.side === px) return p._navBitmap.canvas;
  const layer = document.createElement('canvas');
  layer.width = px;
  layer.height = px;
  const g = layer.getContext('2d');
  g.fillStyle = '#fbfcfe';
  g.fillRect(0, 0, px, px);
  const n = p.points.length;
  const size = n > 20000 ? Math.max(1, ratio) : Math.max(1.5, ratio * 1.3);
  g.fillStyle = 'rgba(86,100,126,0.8)';
  for (let i = 0; i < n; i += 1) {
    g.fillRect(p.points[i][0] * px - size / 2, p.points[i][1] * px - size / 2, size, size);
  }
  p._navBitmap = { side: px, canvas: layer };
  return layer;
}

// 当前视野换算成数据坐标（0..1），再落到缩略图上
function navViewport(W, H, geo) {
  const z = state.zoom;
  const nx0 = ((0 - z.tx) / z.k - geo.ox) / geo.side;
  const nx1 = ((W - z.tx) / z.k - geo.ox) / geo.side;
  const ny0 = ((0 - z.ty) / z.k - geo.oy) / geo.side;
  const ny1 = ((H - z.ty) / z.k - geo.oy) / geo.side;
  const c = (v) => Math.max(0, Math.min(1, v));
  return { x0: c(nx0), y0: c(ny0), x1: c(nx1), y1: c(ny1) };
}

function drawNavigator(p, W, H, geo, zoom) {
  if (zoom.k <= 1.001) return;
  const box = navBox(W, H);
  const inner = navInner(box);
  const vp = navViewport(W, H, geo);
  const rx = inner.x + vp.x0 * inner.side;
  const ry = inner.y + vp.y0 * inner.side;
  const rw = Math.max(4, (vp.x1 - vp.x0) * inner.side);
  const rh = Math.max(4, (vp.y1 - vp.y0) * inner.side);

  ctx.save();
  ctx.beginPath();
  roundRect(ctx, box.x, box.y, box.w, box.h, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(207,214,228,0.95)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.drawImage(overviewBitmap(p, inner.side), inner.x, inner.y, inner.side, inner.side);

  // 视野之外压一层浅色，亮的那块就是此刻屏幕上的范围
  ctx.beginPath();
  ctx.rect(inner.x, inner.y, inner.side, inner.side);
  ctx.rect(rx, ry, rw, rh);
  ctx.fillStyle = 'rgba(150,162,188,0.24)';
  ctx.fill('evenodd');

  // 白描边垫底 + 主色描边，深浅背景下都能看清
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 说明文字：答辩时观众看屏幕，不解释这一块是什么就白画了。
  // 一行放不下（中文字宽是拉丁字符的两倍），拆成两行。
  const cx = box.x + box.w / 2;
  ctx.font = '9.5px ui-monospace, monospace';
  ctx.fillStyle = '#8b96ab';
  ctx.textAlign = 'center';
  ctx.fillText('亮框 = 当前视野', cx, box.y + box.h - 20);
  ctx.fillText('点一下跳过去', cx, box.y + box.h - 8);
  ctx.textAlign = 'left';
  ctx.restore();
}

// 命中判断：返回点击处对应的数据坐标，供"点一下跳过去"用
function navHit(mx, my) {
  const p = state.payload;
  if (!p || state.zoom.k <= 1.001) return null;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const box = navBox(W, H);
  if (mx < box.x || mx > box.x + box.w || my < box.y || my > box.y + box.h) return null;
  const inner = navInner(box);
  return {
    nx: (mx - inner.x) / inner.side,
    ny: (my - inner.y) / inner.side,
  };
}

// 以数据坐标 (nx, ny) 为视野中心；范围仍由 clampZoom 兜底
function centerOn(nx, ny) {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const geo = scatterGeometry(W, H);
  const z = state.zoom;
  z.tx = W / 2 - (geo.ox + nx * geo.side) * z.k;
  z.ty = H / 2 - (geo.oy + ny * geo.side) * z.k;
  clampZoom();
  scheduleRender();
}

// 单步/播放走到"下一条边"时，如果两端都在画面外，就把视野跟过去。
// 放大之后这是唯一还看得见"正在连哪"的办法，跳转后用一行提示说明，不做无声的移动。
function followPending(p) {
  const view = state.view;
  if (!view || state.zoom.k <= 1.001) return false;
  if (!anim.active) return false;
  const k = Math.floor(anim.idx);
  if (k >= anim.total) return false;
  const e = edgeAt(p, k);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const off = (i) => {
    const x = view.toX(p.points[i][0]), y = view.toY(p.points[i][1]);
    return x < 24 || x > W - 24 || y < 24 || y > H - 56;
  };
  if (!off(e[0]) || !off(e[1])) return false;
  centerOn((p.points[e[0]][0] + p.points[e[1]][0]) / 2,
    (p.points[e[0]][1] + p.points[e[1]][1]) / 2);
  return true;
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

// 三档颜色：簇内短边浅灰、跨簇中边蓝、稀疏带长边橙。
// 长边=互达距离被拉长的桥，正是噪声被隔离的地方，必须让它跳出来。
const EDGE_STYLES = [
  { color: 'rgba(160,172,196,0.75)', width: 0.6 },
  { color: 'rgba(90,120,190,0.8)', width: 1.0 },
  { color: 'rgba(232,89,12,0.92)', width: 1.8 },
];

// 第 2 步专用：UMAP 里簇内 MST 边只有一两个像素长，按上面的细线画等于看不见。
// 线宽是显示量（不歪曲任何距离），加粗加深之后，"树在长出来"才真的看得见。
const EDGE_STYLES_BOLD = [
  { color: 'rgba(88,99,122,0.85)', width: 1.25 },
  { color: 'rgba(58,92,168,0.92)', width: 1.55 },
  { color: 'rgba(232,89,12,0.95)', width: 2.2 },
];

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
  const styles = cull && cull.bold ? EDGE_STYLES_BOLD : EDGE_STYLES;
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

/* ------------------------------------------------------------ 第 2 步：MST 生长动画

   HDBSCAN 建 MST 就是按互达距离从小到大接边，所以"生长"用的就是这个顺序，
   不是另编一套叙事。已连的边缓存在离屏画布上：每帧只追加新增的那几条，
   缩放/平移才整层重建，5 万条边也能逐帧播。 */

const anim = {
  active: false,          // 停在中间或正在播（= 不画完整树）
  playing: false,
  idx: 0,                 // 已连边数，浮点（播放时按帧累积）
  total: 0,
  speed: 1,
  baseMs: 7000,           // 完整播一遍的基准时长
  runId: -1,              // 对应 state.runId：换数据/换参数才重置进度
  raf: 0,
  lastTs: 0,
  hintTimer: 0,
  edge: { canvas: null, ctx: null, key: '', idx: 0 },
  dots: { canvas: null, key: '' },
};
const SPEEDS = [0.5, 1, 2];
const ANIM_CYAN = '#0ea5e9';

// 边必须按互达距离升序长出来——这就是 HDBSCAN 建 MST 的顺序。
// 库输出的 MST 通常已经升序，这里校验一次；顺序不对就建索引表，
// 只改变"看的顺序"，不改变任何一条边的权重。
function animOrder(p) {
  if (p._orderChecked) return p._order;
  p._orderChecked = true;
  const edges = p.edges;
  let sorted = true;
  for (let i = 1; i < edges.length; i += 1) {
    if (edges[i][2] < edges[i - 1][2]) { sorted = false; break; }
  }
  if (sorted) { p._order = null; return null; }
  const order = new Int32Array(edges.length);
  for (let i = 0; i < edges.length; i += 1) order[i] = i;
  order.sort((a, b) => edges[a][2] - edges[b][2]);
  p._order = order;
  return order;
}

function edgeAt(p, k) {
  const order = animOrder(p);
  return p.edges[order ? order[k] : k];
}

// 每接上一条边，连通分量就少一个；从 n 走到 1 的过程，
// 就是单链接层次树长出来的过程——第 3 步的纵轴 λ 也在这里出现。
function animComponents(p) {
  if (p._components) return p._components;
  const n = p.point_count;
  const total = p.edges.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i += 1) parent[i] = i;
  const find = (x) => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    while (parent[x] !== root) { const next = parent[x]; parent[x] = root; x = next; }
    return root;
  };
  const out = new Int32Array(total + 1);
  let count = n;
  out[0] = count;
  for (let k = 0; k < total; k += 1) {
    const e = edgeAt(p, k);
    const ra = find(e[0]), rb = find(e[1]);
    if (ra !== rb) { parent[ra] = rb; count -= 1; }
    out[k + 1] = count;
  }
  p._components = out;
  return out;
}

function edgeBucket(p, w) {
  const [lo, hi] = p.edge_range;
  const t = (w - lo) / Math.max(hi - lo, 1e-9);
  return t < 0.45 ? 0 : t < 0.8 ? 1 : 2;
}

// 把第 [from, to) 条边画到 g 上（g 可以是离屏层，所以坐标要按设备像素缩放）
function paintEdgeSlice(g, p, toX, toY, W, H, from, to, ratio) {
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const dense = p.edges.length > 12000;
  const styles = EDGE_STYLES_BOLD;
  for (let pass = 0; pass < styles.length; pass += 1) {
    g.beginPath();
    for (let k = from; k < to; k += 1) {
      const e = edgeAt(p, k);
      if (edgeBucket(p, e[2]) !== pass) continue;
      const x1 = toX(p.points[e[0]][0]), y1 = toY(p.points[e[0]][1]);
      const x2 = toX(p.points[e[1]][0]), y2 = toY(p.points[e[1]][1]);
      // 两端都落在画面同一侧之外，这条边不可能穿过画布
      if ((x1 < -6 && x2 < -6) || (x1 > W + 6 && x2 > W + 6)) continue;
      if ((y1 < -6 && y2 < -6) || (y1 > H + 6 && y2 > H + 6)) continue;
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.strokeStyle = styles[pass].color;
    g.lineWidth = dense ? styles[pass].width * 0.7 : styles[pass].width;
    g.stroke();
  }
}

// 边层：只追加新长出来的边；倒退或换视角才整层重建
function animEdgeLayer(p, toX, toY, W, H, key, upto) {
  const layer = anim.edge;
  const ratio = dpr();
  const pw = Math.round(W * ratio), ph = Math.round(H * ratio);
  if (!layer.canvas) {
    layer.canvas = document.createElement('canvas');
    layer.ctx = layer.canvas.getContext('2d');
  }
  if (layer.canvas.width !== pw || layer.canvas.height !== ph) {
    layer.canvas.width = pw;
    layer.canvas.height = ph;
    layer.key = '';
    layer.idx = 0;
  }
  if (layer.key !== key) {
    layer.key = key;
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.clearRect(0, 0, pw, ph);
    layer.idx = 0;
  }
  if (upto < layer.idx) {              // 回退或拖进度条
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.clearRect(0, 0, pw, ph);
    layer.idx = 0;
  }
  if (upto > layer.idx) {
    paintEdgeSlice(layer.ctx, p, toX, toY, W, H, layer.idx, upto, ratio);
    layer.idx = upto;
  }
  return layer.canvas;
}

// 点层：坐标不变就只画一次。5 万个点每帧重画会掉帧，这一层是它不掉帧的原因。
function animDotLayer(p, step, toX, toY, W, H, key) {
  const layer = anim.dots;
  const ratio = dpr();
  const pw = Math.round(W * ratio), ph = Math.round(H * ratio);
  if (!layer.canvas) layer.canvas = document.createElement('canvas');
  if (layer.key !== key) {
    if (layer.canvas.width !== pw || layer.canvas.height !== ph) {
      layer.canvas.width = pw;
      layer.canvas.height = ph;
    }
    const g = layer.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    paintDots(g, p, step, toX, toY, W, H, ratio);
    layer.key = key;
  }
  return layer.canvas;
}

// 刚接上的那条边用青色描一遍。簇内边只有一两个像素，光加粗还是看不出"正在连哪"，
// 这条会跟着进度往前走的亮线就是眼睛的落点。它不进缓存，每帧只画一条，成本可以忽略。
function drawAnimTail(p, toX, toY) {
  const k = Math.min(anim.total, Math.floor(anim.idx));
  if (k <= 0 || k >= anim.total) return;   // 播完了就不再标"刚连上的那条"，画面就是完整树
  const e = edgeAt(p, k - 1);
  const x1 = toX(p.points[e[0]][0]), y1 = toY(p.points[e[0]][1]);
  const x2 = toX(p.points[e[1]][0]), y2 = toY(p.points[e[1]][1]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = 'rgba(14,165,233,0.85)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
  for (const [x, y] of [[x1, y1], [x2, y2]]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, 6.2832);
    ctx.fillStyle = ANIM_CYAN;
    ctx.fill();
  }
}

// 暂停时标出"下一条要连的是哪两个点"：亮青色双环，外加它们各自的核心距离小圆。
// 只标点、不画预告线——线一画，"接下来这条是桥"的悬念就没了。
function drawAnimPending(p, toX, toY, geo, zoomK) {
  if (!anim.active || anim.playing) return;
  const k = Math.floor(anim.idx);
  if (k >= anim.total) return;
  const e = edgeAt(p, k);
  for (const index of [e[0], e[1]]) {
    const x = toX(p.points[index][0]), y = toY(p.points[index][1]);
    const r = p.core_display[index] * geo.side * zoomK;
    if (r > 1.5) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(14,165,233,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, 6.2832);
    ctx.fillStyle = 'rgba(14,165,233,0.14)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, 6.2832);
    ctx.strokeStyle = ANIM_CYAN;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

// 左上角读数：已连几条、当前这条边的互达距离与 λ、还剩几个连通分量
function drawAnimHud(W, H, p) {
  if (!anim.active) return;
  const k = Math.min(anim.total, Math.floor(anim.idx));
  const parts = [`已连 ${k}/${anim.total}`];
  if (k > 0) {
    const w = edgeAt(p, k - 1)[2];
    parts.push(`w=${fmt(w, 3)}`);
    parts.push(`λ=${fmt(1 / Math.max(w, 1e-9), 2)}`);
  }
  parts.push(`组件 ${animComponents(p)[k]}`);
  if (anim.playing) parts.push(`${anim.speed}×`);
  const text = parts.join(' · ');
  ctx.font = '11px ui-monospace, monospace';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(6, 4, tw + 16, 20);
  ctx.fillStyle = '#2f3a52';
  ctx.fillText(text, 13, 18);
}

/* ---- 控制条 ---- */

function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

function showAnimHint(text) {
  const el = $('anim-hint');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(anim.hintTimer);
  anim.hintTimer = setTimeout(() => el.classList.remove('on'), 1800);
}

function hideAnimHint() {
  clearTimeout(anim.hintTimer);
  $('anim-hint').classList.remove('on');
}

function syncAnimUi() {
  const bar = $('anim-bar');
  const show = state.step === 2 && !!state.payload && anim.total > 0;
  bar.hidden = !show;
  if (!show) return;
  const done = anim.idx >= anim.total - 1e-9;
  setText($('anim-play'), anim.playing ? '‖ 暂停' : done ? '↻ 重播' : '▶ 播放');
  $('anim-prev').disabled = anim.idx <= 1e-9;
  $('anim-next').disabled = done;
  setText($('anim-count'), `${Math.floor(anim.idx)} / ${anim.total}`);
  setText($('anim-speed'), `${anim.speed}×`);
  const range = $('anim-range');
  const pos = String(Math.round((anim.idx / Math.max(1, anim.total)) * 1000));
  if (range.value !== pos) range.value = pos;
}

// 进入第 2 步：一律从"一条都没连"开始。树是这一步要现场长出来的东西，
// 一进来就画好完整树，等于把答案提前摆在桌上。
function animEnter() {
  const p = state.payload;
  if (!p) return;
  if (anim.runId !== state.runId) {
    anim.runId = state.runId;
    anim.total = p.edges.length;
    // 5 万点时每条边都要占一帧，基准时长拉长到 12 秒，否则看起来就是刷屏
    anim.baseMs = p.point_count > 20000 ? 12000 : 7000;
  }
  anim.idx = 0;
  anim.active = true;
  // 每次进来都是干净起点：空树 + 灰点 + 不借第 5 步的簇色
  state.showFinalColors = false;
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  anim.edge.key = '';
  anim.dots.key = '';
  syncAnimUi();
}

function animLeave() {
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  anim.edge.key = '';
  anim.dots.key = '';
  hideAnimHint();
}

function animToggle() {
  if (state.step !== 2 || !state.payload) return;
  if (anim.playing) { animPause(); return; }
  if (anim.idx >= anim.total - 1e-9) anim.idx = 0;   // 播完了：从头再来
  anim.active = true;
  anim.playing = true;
  anim.lastTs = 0;
  syncAnimUi();
  cancelAnimationFrame(anim.raf);
  drawScatter(2);                                    // 立刻清成空画面，别等下一帧
  anim.raf = requestAnimationFrame(animTick);
}

function animPause(reason, redraw = true) {
  if (!anim.playing) return;
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  if (reason) showAnimHint(reason);
  if (redraw) render();
}

// 上一步 / 下一步：暂停 + 精确地退/进一条边。
// 播放中按它也成立——语义是"先停住，再走这一条"，不用先点暂停。
function animStepBy(delta) {
  if (state.step !== 2 || !state.payload) return;
  if (anim.playing) {
    anim.playing = false;
    anim.lastTs = 0;
    cancelAnimationFrame(anim.raf);
  }
  anim.active = true;
  anim.idx = delta > 0
    ? Math.min(anim.total, Math.floor(anim.idx) + 1)
    : Math.max(0, Math.ceil(anim.idx) - 1);
  // 放大到看不清整体时，下一条边的两端可能都在画面外；跟过去并说明，不做无声的跳转
  const moved = followPending(state.payload);
  render();
  if (moved) showAnimHint('视野已跟到下一条边');
}

function animSeek(ratio) {
  if (state.step !== 2 || !state.payload) return;
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  anim.active = true;
  anim.idx = Math.max(0, Math.min(1, ratio)) * anim.total;
  syncAnimUi();
  scheduleRender();                                  // 拖动时每帧最多重画一次
}

function animCycleSpeed() {
  anim.speed = SPEEDS[(SPEEDS.indexOf(anim.speed) + 1) % SPEEDS.length];
  anim.lastTs = 0;                                   // 换速不要跳一大步
  syncAnimUi();
}

function animTick(ts) {
  if (!anim.playing) return;
  const p = state.payload;
  if (!p || state.step !== 2) { anim.playing = false; return; }
  if (!anim.lastTs) anim.lastTs = ts;
  const dt = Math.min(80, ts - anim.lastTs);         // 切走标签页再回来，别一步跳完
  anim.lastTs = ts;
  const per = anim.baseMs / Math.max(1, anim.total); // 每条边约多少毫秒
  anim.idx = Math.min(anim.total, anim.idx + (dt / per) * anim.speed);
  drawScatter(2);                                    // 只重画画布，不动侧栏，hover 也不打断
  syncAnimUi();
  if (anim.idx >= anim.total) {
    anim.playing = false;
    anim.lastTs = 0;
    render();                                        // 收尾：完整树 + 侧栏
    return;
  }
  anim.raf = requestAnimationFrame(animTick);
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
  const W = canvas.clientWidth, H = canvas.clientHeight;
  // 动画每帧都会走到这里：坐标没变就不必把几万个点重新塞一遍网格
  const sig = `${W}x${H}|${state.zoom.k}|${state.zoom.tx}|${state.zoom.ty}`;
  const old = state.hitGrid;
  if (old && old.sig === sig && old.payload === p) return;
  const cell = 14;
  const grid = new Map();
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
  state.hitGrid = { grid, cell, toX, toY, sig, payload: p };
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

  // 候选簇的出生高度：一律中性灰虚线，只说明"这里有个簇出生"。
  // 至于是不是被 stability 选中，第 4 步才揭晓——这一步不能用颜色替它回答。
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120,132,158,0.45)';
  ctx.beginPath();
  // 候选簇上百个时，整幅宽的虚线会糊成一片，退化成左侧一小段刻度
  const tick = p.clusters.length > 40 ? 14 : box.w;
  for (const cluster of p.clusters) {
    if (cluster.decision === 'root' || !cluster.birth_lambda) continue;
    const y = toY(1 / cluster.birth_lambda);
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + tick, y);
  }
  ctx.stroke();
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
  if (clustersRevealed(step)) {
    chips.push(`<span class="chip">簇 <strong>${s.clusters}</strong></span>`);
    chips.push(`<span class="chip${s.noise_pct > 0 ? ' warn' : ''}">噪声 <strong>${s.noise}（${s.noise_pct}%）</strong></span>`);
  }
  // 第 1–3 步还没走到"定簇"，顶上只报点数，不报簇数
  if (!clustersRevealed(step)) chips.push(`<span class="chip">点数 <strong>${p.point_count}</strong></span>`);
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
  if (clustersRevealed(step)) {
    for (let i = 0; i < p.summary.clusters; i += 1) {
      items.push(`<span class="hoverable" data-mix="${i}"><i style="background:${colorOf(i)}"></i>簇 ${i}</span>`);
    }
    if (p.summary.noise > 0) {
      items.push(`<span class="hoverable" data-mix="-1"><i style="background:${NOISE}"></i>噪声</span>`);
    }
  } else {
    // 第 2 步：此刻还没有簇，点的颜色不带任何信息
    items.push('<span class="legend-quiet">此刻还没有簇，点的颜色不带信息</span>');
  }
  if (step === 2) {
    // 分档只看互达距离的相对位置（t<0.45 / t<0.8 / 其余），跟簇无关，所以名字里不能出现"簇"
    items.push('<span><i style="background:#a0acc4"></i>短边（最短 45%）</span>'
      + '<span><i style="background:#5a78be"></i>中长边</span>'
      + '<span><i style="background:#e8590c"></i>长边（最长 20%，桥）</span>');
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
        <dt>边数</dt><dd>${p.edges.length}（n−1）</dd>
        <dt>最短互达距离</dt><dd>${fmt(lo)}</dd>
        <dt>最长互达距离</dt><dd>${fmt(hi)}</dd>
        <dt>校验</dt><dd>偏差 ${p.checks.mreach_vs_mst_max_error.toExponential(1)}</dd>
      </dl>
      <p class="hint">最长的那条边就是整棵树的"入口"，它的长度决定了 -1 噪声点的分数线。</p>
      <p class="hint">右下角可以播放：边按互达距离从小到大长出来，这就是建树的真实顺序。空格播放/暂停，<b>N</b> 下一条、<b>B</b> 上一条，进度条能拖到任意位置。</p>
      <p class="hint">进来是空树，播到底才是完整树。此刻算法还不知道有几个簇，所以点统一是灰的；右上角「回看」可以把第 5 步的簇色借来对照。</p>
      <p class="hint">放大之后左下角会出现整幅点云的缩略图：亮框是当前视野，点一下就能跳过去——×40 时靠拖动要走几十屏。</p>`;
  } else if (step === 3) {
    const maxDist = p.linkage.length ? p.linkage[p.linkage.length - 1][2] : 0;
    const births = p.clusters.filter((c) => c.decision !== 'root' && c.birth_lambda)
      .map((c) => 1 / c.birth_lambda).sort((a, b) => a - b);
    panel.innerHTML = `<h3>层次树</h3>
      <dl class="kv">
        <dt>叶子</dt><dd>${p.point_count}</dd>
        <dt>合并次数</dt><dd>${p.linkage.length}</dd>
        <dt>树高（最长边）</dt><dd>${fmt(maxDist)}</dd>
        <dt>候选簇出生高度</dt><dd>${births.length ? `${fmt(births[0])} ~ ${fmt(births[births.length - 1])}` : '—'}</dd>
      </dl>
      <p class="hint">虚线是每个候选簇"出生"的高度——这一步还不知道谁会留下，所以不上色。注意它们散落在不同高度：固定高度切一刀，必然会切错。</p>`;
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
  let navPress = false;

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
    if (event.key === 'ArrowRight') { gotoStep(state.step + 1); return; }
    if (event.key === 'ArrowLeft') { gotoStep(state.step - 1); return; }
    // 第 2 步的生长动画：空格播放/暂停，N 下一条，B 上一条
    if (state.step !== 2 || !state.payload) return;
    if (event.key === ' ') { event.preventDefault(); animToggle(); }
    else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); animStepBy(1); }
    else if (event.key === 'b' || event.key === 'B') { event.preventDefault(); animStepBy(-1); }
  });

  canvas.addEventListener('mousemove', (event) => {
    const tooltip = $('tooltip');
    if (drag || !state.payload || state.step === 3 || state.step === 4) {
      tooltip.hidden = true;
      clearHoverLayer();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left, my = event.clientY - rect.top;
    // 缩略图上不认点：那里每一点都代表几十个散点，hover 没有意义
    if (navHit(mx, my)) {
      tooltip.hidden = true;
      clearHoverLayer();
      canvas.style.cursor = 'pointer';
      return;
    }
    const index = hitTest(mx, my);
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
    // 第 2 步（未开回看）不剧透：簇号、纯度、成员概率、GLOSH 都是第 4/5 步才有的东西
    const revealed = clustersRevealed(state.step);
    const mix = revealed && label >= 0 ? mixOf(label) : null;
    tooltip.hidden = false;
    tooltip.innerHTML = `<img src="${thumbUrl(index)}" alt="">
      <div>#${index}${revealed ? ` · ${label < 0 ? '噪声' : `簇 ${label}`}` : ''}</div>
      ${truth ? `<div>真实标签 ${truth}</div>` : ''}
      ${mix ? `<div>本簇纯度 ${(mix.purity * 100).toFixed(0)}% · ${mix.labels[0].name}</div>` : ''}
      <div class="tt-key">核心距离 <b>${fmt(p.core[index], 4)}</b></div>
      ${coreSourceRows(p, index)}
      ${revealed ? `<div>成员概率 ${fmt(p.probabilities[index], 2)}</div>
      <div>GLOSH ${fmt(p.outlier_scores[index], 2)}</div>` : ''}`;
    // 卡片让开这个点的核心距离圆，否则一 hover 就把要看的圆整个盖住
    const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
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
    // 边播边缩放容易晃眼：一缩放就自动暂停，并说明原因
    if (anim.playing) animPause('缩放 · 已暂停', false);
    const rect = canvas.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, event.deltaY);
    $('tooltip').hidden = true;
    clearHoverLayer();
  }, { passive: false });

  canvas.addEventListener('mousedown', (event) => {
    if (!zoomable() || event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    // 缩略图优先：按在它上面就是"跳过去"，不是平移
    const hit = navHit(event.clientX - rect.left, event.clientY - rect.top);
    if (hit) {
      navPress = true;
      centerOn(Math.max(0, Math.min(1, hit.nx)), Math.max(0, Math.min(1, hit.ny)));
      $('tooltip').hidden = true;
      clearHoverLayer();
      event.preventDefault();
      return;
    }
    if (state.zoom.k <= 1.001) return;
    drag = { x: event.clientX, y: event.clientY, tx: state.zoom.tx, ty: state.zoom.ty };
    canvas.style.cursor = 'grabbing';
    $('tooltip').hidden = true;
    clearHoverLayer();
    event.preventDefault();                       // 拖动时不要选中文字/拖出图片
  });
  window.addEventListener('mousemove', (event) => {
    if (navPress) {
      const rect = canvas.getBoundingClientRect();
      const inner = navInner(navBox(canvas.clientWidth, canvas.clientHeight));
      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      centerOn(clamp01((event.clientX - rect.left - inner.x) / inner.side),
        clamp01((event.clientY - rect.top - inner.y) / inner.side));
      return;
    }
    if (!drag) return;
    state.zoom.tx = drag.tx + (event.clientX - drag.x);
    state.zoom.ty = drag.ty + (event.clientY - drag.y);
    clampZoom();
    scheduleRender();
  });
  window.addEventListener('mouseup', () => {
    navPress = false;
    if (!drag) return;
    drag = null;
    canvas.style.cursor = state.zoom.k > 1.001 ? 'grab' : 'default';
  });
  canvas.addEventListener('dblclick', () => {
    if (!zoomable() || state.zoom.k <= 1.001) return;
    animPause(null, false);
    resetZoom();
    render();
  });
  $('focus-core').addEventListener('click', () => { focusLargestCore(); });
  $('reveal-colors').addEventListener('click', () => {
    state.showFinalColors = !state.showFinalColors;
    $('tooltip').hidden = true;
    render();
  });

  // ---- 第 2 步的生长动画控制条
  $('anim-play').addEventListener('click', () => animToggle());
  $('anim-prev').addEventListener('click', () => animStepBy(-1));
  $('anim-next').addEventListener('click', () => animStepBy(1));
  $('anim-speed').addEventListener('click', () => animCycleSpeed());
  $('anim-range').addEventListener('input', (event) => {
    animSeek(Number(event.target.value) / 1000);
  });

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
