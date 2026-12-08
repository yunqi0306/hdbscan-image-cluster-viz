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
      <p class="hint">按右下角播放，画面会逐条"读"上一步的边：MST 上亮一条，树上就多一次合并。树不是重新长一遍，只是把同样的边换个方向记了一遍——<b>这棵树不包含任何新信息</b>，它只是上一步那 499 条边的另一种排列。认下这一点，后面才有得谈。</p>
      <p class="hint">底部那些合并挤在一起看不清时：滚轮放大（以鼠标为中心）、按住拖动平移、双击复位。左侧刻度会跟着重算——放大之后出现的那些更细的值，才是你此刻真正看到的高度范围。</p>
      <p class="hint">想知道某一根线到底多高：把鼠标停上去，它会整段亮起来，并报出这次合并的互达距离。纵轴底边标的那条线是真 <code>0</code>——叶子还没跟任何东西合并过，高度就是 0；而 0 挤不进对数轴，所以 0 和最小合并高度之间单独留了一条窄带。</p>
      <p class="hint">问题来了：在哪个高度切一刀，才算"真正的簇"？固定高度切就是 DBSCAN，切不准就全错。下一步给出 HDBSCAN 的答案。</p>`,
  },
  {
    n: 4, short: '凝聚树',
    title: '第 4 步 · 压缩凝聚树与 excess of mass',
    sub: '先拆开整棵树，再看每个簇活多长、面积多大，最后按稳定性从根往下挑——不切高度，让树自己说哪些簇值得留下。',
    note: K('每个候选簇活多长（λ 区间），以及它的稳定性面积',
      '该保留父还是保留子——excess of mass 正在这一步算') + `<h3>这一步在做什么</h3>
      <p><b>① 分解</b>：还在第 3 步那棵树上，按边长从大到小<b>一刀一刀</b>拆——每拆一刀，那根横梁消失。拆完树上不再有线。标题里的「已分成 N 块」= 刀数 + 1，画面上一块不多一块不少。</p>
      <p><b>② 生长</b>：换成 λ 轴（0 在底、往上越紧密），每个候选簇从底往上长到自己的死亡 λ。它不是一个矩形，而是<b>一摞阶梯</b>：λ 每走一步就有点掉出去（或分给子块），宽度跟着收窄。每一层单独画成矩形并写上「n 点 × Δλ = 面积」，逐层相加就是这一块的稳定性。</p>
      <p><b>③ 判决</b>：从根开始只问一句——子树面积之和比自身大吗？大就拆开、接着判子块；不大就选它，并且它的所有后代当场作废。这就是 excess of mass。判的时候画布上<b>靛蓝</b>那块是这一块的「自身」，<b>琥珀</b>那一摞是它的「子树」，一眼看清在比谁；真正的面积以卡片里那两根条为准（活过轴顶的块在画布上被截断了，看面积会被骗）。判完颜色交还给结论。</p>
      <p class="hint">横轴继承第 3 步的叶序，所以块的位置和上面那棵树是对齐的：你能看出哪一段枝变成了哪个块。父块的宽度正好等于子块之和。</p>
      <p class="hint">纵轴只画到所有块都出生的那个 λ。再往下只是单个点陆续离开（λ 一直到 9.5），拉到 9.5 会把所有拆分挤进顶部 3%。所以活得更久的块画到顶边为止，顶边的 ▲ 表示它还在继续。</p>
      <p class="hint">右侧表格里"子树"大于"自身"的簇会被拆开；反过来的是被上层吸收的。注意有些块自己明明比子树大也没被选：它的祖先已经被选走了，后代替父作废。</p>`,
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
  examples: [], exampleId: null,
  mcs: 26, ms: 2, payload: null, step: 1,
  selectedCluster: null, hoverIndex: null, busy: false,
  requestSeq: 0, runId: 0, view: null, hitGrid: null, startedAt: 0,
  treeHover: null,          // 第 3 步：鼠标指到的是第几次合并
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
    option.textContent = `${item.name} · ${item.count} 张 · ${item.dim}D${mark}`;
    select.appendChild(option);
  }
  // 默认打开 50 张这份：演示看的是「一个人能一眼数完的结构」，
  // 500 张那两份的树密到看不清刀，讲分解和时间轴都吃亏
  const preferred = state.examples.find((x) => x.name.includes('CIFAR-10') && x.count === 50)
    || state.examples.find((x) => x.name.includes('Imagenette') && x.count === 500)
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
    needsEmbed ? `这份数据有 ${count} 张，要先生成嵌入，可能几分钟，只做一次。`
      : `${count} 个点，mcs=${state.mcs}，ms=${state.ms}`);
  state.startedAt = performance.now();

  try {
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        example_id: state.exampleId, min_cluster_size: state.mcs,
        min_samples: state.ms,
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
    stepViews.clear();                      // 结果变了，各步记下的视野一起作废
    if (state.step === 2) animEnter();      // 换了数据/参数：边数变了，动画回到完整树
    if (state.step === 3) treeEnter();      // 同上：合并次数变了，读边进度和树的视野都重来
    if (state.step === 4) {
      morphStop();                          // 旧数据的变形进度对新数据没有意义，从头播
      morphEnter();
    }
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
  // 小数据集的下限是 4 不是 3：mcs=3 时十来个点的团会被切成 3~5 点的碎簇，
  // 默认视图一打开就是五六个簇，看起来像程序算错了
  if (n <= 1000) return { mcs: Math.max(4, Math.round(n * 0.052)), ms: 2 };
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

// 返程倒播：往回退一步时，先把当前这一步的动画倒着播完（1.2 秒），播完再真正切换。
// 和 3→4 那套拆除的反播同一条规矩——反播只维持空间连续性，不加文字、也不比正播长。
const rewind = {
  active: false, to: 1, kind: 'tree', from: 0, prog: 0, ms: 1200, raf: 0, lastTs: 0,
};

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
  // 高维数据没有六步可走，页码与鼠标滚轮都不该改变视图
  if (state.payload && state.payload.mode === 'result') return;
  const next = Math.max(1, Math.min(STEPS.length, n));
  if (next === state.step) return;               // 点当前这一步不算切换，别把现场重置掉
  if (rewind.active) rewindCancel();             // 倒播没播完又点了别的：就地停手，直接跳
  if (skip.active) skipCancel();
  // 跨两步以上：不是瞬移过去再播目标步，而是把路径上每一步的动画依次走完
  if (Math.abs(next - state.step) > 1) {
    skipStart(next);
    return;
  }
  // 往回退一步：先把当前这一步的动画倒着播完，再真正切换。
  // 4→3 不走这里（它有自己那套两段变形），其余的相邻返程都在这里接上。
  if (next === state.step - 1 && state.step !== 4 && canRewind()) {
    startRewind(next);
    return;
  }
  applyStep(next, true);                         // 交给 applyStep 判断是不是"往前走一步"
}

// 真正的切换。auto=true 表示是一步步往前走（1→2、2→3），把那一步的动画从头播一遍；
// quiet=true 表示这一步只是"路过"（跨步跳的中间站），动画由调用方自己驱动，不要自己播。
function applyStep(next, auto = false, quiet = false) {
  const leavingB = state.step === 2;
  const leavingC = state.step === 3;
  const leavingD = state.step === 4;
  // 只有 1→2、1→3（含网址直接打开第 2/3 步）、2→3 算"往前走"：那一步的动画从头播。
  // 4→3 走自己那套反播，其它跨步跳、往回走、改参数重跑一律接着上次的现场。
  const forward = auto && next > state.step && next <= 3;
  // 换屏就把 hover 的高亮收掉：它画在独立图层上，不跟着画面重绘一起消失
  state.treeHover = null;
  clearHoverLayer();
  morphSettle();                                 // 半成品树不能留在画布上冒充某一层结论
                                                 // （从第 4 步走、或反播中途走开，都落到各自终态）
  saveStepView(state.step);                      // 记下离开那一步的视野
  state.step = next;
  state.selectedCluster = null;
  if (next === 2) {
    // 第一次进第 2 步：从整幅树看起（不继承第 1 步放大到某个圆上的视野）；
    // 从别的步骤切回来：视野和动画进度都接着上次
    if (!restoreStepView(2)) resetZoom();
    animEnter(forward);
  } else if (leavingB) {
    animLeave();                                 // 收起控制条，同时存下第 2 步的现场
  }
  if (next === 3) {
    // 树用的是自己那套视野：别把上一步放大到某个圆上的散点视野带进来（否则底纹的点会跟着变大）
    state.zoom.k = 1;
    state.zoom.tx = 0;
    state.zoom.ty = 0;
    treeEnter(forward);
    if (leavingD && !quiet) morphReverse();      // 从第 4 步回来：反着播一遍，画面才接得上
                                                 // 路过的第 4 步不走两段反播，那一档由 skip 自己收
  } else if (leavingC) {
    treeLeave();                                 // 存下读边进度，回来接着读
  }
  if (next === 4) morphEnter();
  render();
}

// 只有"上一步"那两步有东西可以倒着播：第 2 步的 MST 生长、第 3 步的读边
function canRewind() {
  if (!state.payload) return false;
  if (state.step === 3) return tree.idx > 0.5;
  if (state.step === 2) return anim.idx > 0.5;
  return false;
}

function startRewind(to) {
  const kind = state.step === 3 ? 'tree' : 'anim';
  const target = kind === 'tree' ? tree : anim;
  target.playing = false;                        // 倒播期间这条时间线归 rewind 独占
  target.lastTs = 0;
  cancelAnimationFrame(target.raf);
  rewind.active = true;
  rewind.to = to;
  rewind.kind = kind;
  rewind.from = target.idx;
  rewind.prog = 0;
  rewind.lastTs = 0;
  syncAnimUi();
  if (reduceMotion()) { rewindCancel(true); return; }
  rewind.raf = requestAnimationFrame(rewindTick);
}

function rewindTick(ts) {
  if (!rewind.active) return;
  if (!rewind.lastTs) rewind.lastTs = ts;
  const dt = Math.min(80, ts - rewind.lastTs);
  rewind.lastTs = ts;
  rewind.prog = Math.min(1, rewind.prog + dt / rewind.ms);
  const eased = rewind.prog * rewind.prog * (3 - 2 * rewind.prog);
  const value = rewind.from * (1 - eased);
  if (rewind.kind === 'tree') {
    tree.idx = value;
    drawTreeStep();
  } else {
    anim.idx = value;
    drawScatter(2);
  }
  syncAnimUi();
  if (rewind.prog >= 1) { rewindCancel(true); return; }
  rewind.raf = requestAnimationFrame(rewindTick);
}

// 播完（或被打断）一律落到"空"：返程的终点就是这一步动画的起点。
// finished 时才继续切换；被打断时交给调用方，别在半路上切。
function rewindCancel(finished = false) {
  if (!rewind.active) return;
  cancelAnimationFrame(rewind.raf);
  rewind.active = false;
  const to = rewind.to;
  if (rewind.kind === 'tree') {
    tree.idx = 0;
    tree.lastTs = 0;
  } else {
    anim.idx = 0;
    anim.lastTs = 0;
    anim.edge.key = '';
  }
  syncAnimUi();
  if (finished) applyStep(to);
}

/* ---- 跨步跳：把路径上每一步的动画依次走完，再落到目标步 ---- */

// 一次跨两步以上（点步骤列表、或者从第 2 步直接点第 4 步）原先只是"瞬移过去，
// 再播目标步自己的动画"：2→4 看到的是树凭空满屏，而不是从第 2 步走到第 4 步。
// 这里把路径上每一步的动画依次快进走完（每段 340ms），目标步仍走正常路径。
// 只有第 2/3/4 步有可走的动画（MST 生长、读边、拆除），第 5/6 步是同一张散点图，不停留。
const skip = {
  active: false, plan: [], at: 0, to: 1, dir: 1,
  from: 0, target: 0, prog: 0, raf: 0, lastTs: 0,
};

const SKIP_MS = 340;

function skipStart(to) {
  const from = state.step;
  const dir = to > from ? 1 : -1;
  const plan = [];
  // 起点这一步自己的动画也要先补完：它可能才读到一半，直接切走同样是"跳"。
  // resume 段不重新进入这一步，只接着它现在的进度往下推。
  if (from === 2 && anim.idx < anim.total - 0.5) plan.push({ step: 2, resume: true });
  if (from === 3 && tree.idx < tree.total - 0.5) plan.push({ step: 3, resume: true });
  for (let s = from + dir; s !== to; s += dir) {
    if (s === 2 || s === 3 || s === 4) plan.push({ step: s, resume: false });
  }
  if (!plan.length || reduceMotion()) { applyStep(to, true); return; }
  skip.active = true;
  skip.plan = plan;
  skip.at = 0;
  skip.to = to;
  skip.dir = dir;
  skipStartSegment();
  skip.raf = requestAnimationFrame(skipTick);
}

// 进入路过的那一步，并把它要走的量摆到起点（往前从 0 起、往回从满起）
function skipStartSegment() {
  const seg = skip.plan[skip.at];
  const s = seg.step;
  if (!seg.resume) applyStep(s, false, true);     // 静默进入：这一段的时间线归这里
  skip.prog = 0;
  skip.lastTs = 0;
  if (s === 2) {
    anim.playing = false;
    cancelAnimationFrame(anim.raf);
    // 补完起点：从它此刻读到的地方接着推，不是从头再播一遍
    skip.from = seg.resume ? Math.min(anim.idx, anim.total) : (skip.dir > 0 ? 0 : anim.total);
    skip.target = skip.dir > 0 ? anim.total : 0;
    anim.idx = skip.from;
    anim.edge.key = '';
  } else if (s === 3) {
    tree.playing = false;
    cancelAnimationFrame(tree.raf);
    skip.from = seg.resume ? Math.min(tree.idx, tree.total) : (skip.dir > 0 ? 0 : tree.total);
    skip.target = skip.dir > 0 ? tree.total : 0;
    tree.idx = skip.from;
  } else {
    morphStop();
    skip.from = skip.dir > 0 ? 0 : 1;
    skip.target = skip.dir > 0 ? 1 : 0;
    morph.t = skip.from;
    morph.prog = 0;
    morph.phase = 'morph';
    morph.upto = tree.total;
    morph.targetIdx = tree.total;
  }
  skipPaint();
  syncAnimUi();
}

function skipPaint() {
  const s = skip.plan[skip.at].step;
  if (s === 2) drawScatter(2);
  else if (s === 3) drawTreeStep();
  else if (s === 4) drawMorph(morph.t, tree.total);
}

function skipTick(ts) {
  if (!skip.active) return;
  if (!skip.lastTs) skip.lastTs = ts;
  const dt = Math.min(80, ts - skip.lastTs);
  skip.lastTs = ts;
  skip.prog = Math.min(1, skip.prog + dt / SKIP_MS);
  const eased = skip.prog * skip.prog * (3 - 2 * skip.prog);
  const value = skip.from + (skip.target - skip.from) * eased;
  const s = skip.plan[skip.at].step;
  if (s === 2) { anim.idx = value; drawScatter(2); }
  else if (s === 3) { tree.idx = value; drawTreeStep(); }
  else { morph.t = value; drawMorph(value, tree.total); }
  syncAnimUi();
  if (skip.prog < 1) { skip.raf = requestAnimationFrame(skipTick); return; }
  // 这一段走到底：落定之后才进下一段，避免两段之间留着半成品
  if (s === 2) { anim.idx = skip.target; anim.edge.key = ''; }
  else if (s === 3) { tree.idx = skip.target; }
  else { morph.t = skip.target; morph.phase = 'done'; }
  skip.at += 1;
  if (skip.at >= skip.plan.length) { skipFinish(); return; }
  skipStartSegment();
  skip.raf = requestAnimationFrame(skipTick);
}

// 路过都走完了，目标步回到正常路径：第 2/3 步自动播、第 4 步播 3 秒的拆除、其余直接切
function skipFinish() {
  if (!skip.active) return;
  const to = skip.to;
  skip.active = false;
  cancelAnimationFrame(skip.raf);
  applyStep(to, to > state.step && to <= 3);
}

// 跳到一半又点了别的：就地落在当前段的终点，不留半成品
function skipCancel() {
  if (!skip.active) return;
  const s = skip.plan[skip.at].step;
  skip.active = false;
  cancelAnimationFrame(skip.raf);
  if (s === 2) { anim.idx = skip.target; anim.edge.key = ''; }
  else if (s === 3) { tree.idx = skip.target; }
  else { morph.t = skip.target; morph.phase = 'done'; morphStop(); }
  syncAnimUi();
}

function render() {
  const p = state.payload;
  const meta = STEPS[state.step - 1];
  $('mix-pop').hidden = true;
  $('mix-pop').dataset.key = '';
  clearHoverLayer();

  // 高维嵌入画不出来，直接给结论，不摆六步（也不摆一张骗人的投影图）
  const resultMode = !!(p && p.mode === 'result');
  document.body.classList.toggle('result-mode', resultMode);
  $('result-view').hidden = !resultMode;
  if (resultMode) {
    document.querySelectorAll('#step-list button').forEach((button) => {
      button.classList.remove('active', 'done');
    });
    $('prev-step').disabled = true;
    $('next-step').disabled = true;
    renderResult(p);
    return;
  }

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
  // 「回看」只属于第 2 步：其余步骤的颜色本来就是那一步算出来的，不需要借
  const reveal = $('reveal-colors');
  reveal.hidden = meta.n !== 2;
  reveal.classList.toggle('on', state.showFinalColors);
  reveal.textContent = state.showFinalColors ? '回看中：按最终簇上色' : '回看：按最终簇上色';
  $('run-info').textContent = `${p.example.name} · UMAP-${p.dim}D · 嵌入 ${p.timing.embed_seconds}s · `
    + `HDBSCAN ${p.timing.fit_seconds}s`;

  // 第 3 步的树有 treeZoom，第 4 步的凝聚树有 condZoom，两步都不用散点那套缩放
  canvas.style.cursor = activeZoomK() > 1.001 ? 'grab' : 'default';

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

  if (meta.n === 3) {
    // 从第 4 步反播回来时，画面暂时由 drawMorph 接手；播完 t=0，两者本来就该一模一样
    if (morph.playing) drawMorph(morph.t, morph.upto);
    else drawTreeStep();
  } else if (meta.n === 4) drawMorph(morph.t, Math.floor(tree.idx));
  else drawScatter(meta.n);
  buildSidePanel(meta.n, p);
  syncAnimUi();
}

/* ------------------------------------------------------------ 高维：只给结果 */

// 大于二维的嵌入没法在屏幕上忠实还原，硬画一张散点图等于用投影冒充几何。
// 所以这里不给过程，只给结论：每个簇多大、多纯，里面实际是哪几张图。
function renderResult(p) {
  const s = p.summary;
  $('step-title').textContent = '聚类结果';
  $('step-subtitle').textContent = `嵌入是 ${p.dim} 维，平面放不下，直接给最终结论。`;
  $('step-chips').innerHTML = `<span class="chip">簇 <strong>${s.clusters}</strong></span>`
    + `<span class="chip${s.noise_pct > 0 ? ' warn' : ''}">噪声 <strong>${s.noise}（${s.noise_pct}%）</strong></span>`
    + `<span class="chip">点数 <strong>${p.point_count}</strong></span>`;
  $('legend').innerHTML = '';
  $('reveal-colors').hidden = true;
  $('focus-core').hidden = true;
  $('run-info').textContent = `${p.example.name} · UMAP-${p.dim}D · 嵌入 ${p.timing.embed_seconds}s · `
    + `HDBSCAN ${p.timing.fit_seconds}s`;
  $('step-note').innerHTML = `<h3>为什么只有结果</h3>
    <p>这份数据的嵌入是 <b>${p.dim} 维</b>。二维以上的距离没法在平面上忠实画出来，
    所以这里不摆散点图，也不演六步——免得把投影当成几何讲。</p>
    <p class="hint">想看过程：把这份数据改成 2 维嵌入再打开，就会回到六步视图。</p>`;
  $('side-panel').innerHTML = resultSidePanel(p);
  $('result-view').innerHTML = resultCards(p);
}

function resultSidePanel(p) {
  const s = p.summary;
  const sizes = Object.entries(s.sizes)
    .map(([label, count]) => [Number(label), count])
    .sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...sizes.map(([, count]) => count));
  const bars = sizes.slice(0, 8).map(([label, count]) => `<div class="bar-row">
      <span>簇 ${label}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${(count / max) * 100}%"></span></span>
      <span>${count}</span></div>`).join('');
  const rest = sizes.length > 8 ? `<p class="hint">另有 ${sizes.length - 8} 个簇未列出。</p>` : '';
  return `<h3>结果概览</h3>
    <dl class="kv">
      <dt>总点数</dt><dd>${p.point_count}</dd>
      <dt>簇数</dt><dd>${s.clusters}</dd>
      <dt>噪声</dt><dd>${s.noise}（${s.noise_pct}%）</dd>
      <dt>最大簇</dt><dd>${sizes.length ? `${sizes[0][1]} 张` : '—'}</dd>
      <dt>min_cluster_size</dt><dd>${p.params.min_cluster_size}</dd>
      <dt>min_samples</dt><dd>${p.params.min_samples}</dd>
      <dt>嵌入维度</dt><dd>${p.dim}</dd>
    </dl>
    <h3 style="margin-top:14px">簇大小</h3>
    <div class="bars">${bars}</div>${rest}`;
}

function resultCards(p) {
  const buckets = new Map();
  p.labels.forEach((label, index) => {
    if (!buckets.has(label)) buckets.set(label, []);
    buckets.get(label).push(index);
  });
  const prob = p.probabilities;
  const shots = (list, limit) => list.slice().sort((a, b) => prob[b] - prob[a]).slice(0, limit);

  const sizes = Object.entries(p.summary.sizes)
    .map(([label, count]) => [Number(label), count])
    .sort((a, b) => b[1] - a[1]);

  const cards = sizes.map(([label, count]) => {
    const members = buckets.get(label) || [];
    const picked = shots(members, 6);
    // 库给的代表图排第一，剩下的按成员概率补满
    const exemplar = p.exemplars[label];
    if (Number.isInteger(exemplar) && !picked.includes(exemplar)) picked.unshift(exemplar);
    const thumbs = picked.slice(0, 6)
      .map((index) => `<img loading="lazy" src="${thumbUrl(index)}" alt="">`).join('');
    const avg = members.length
      ? members.reduce((acc, index) => acc + prob[index], 0) / members.length : 0;
    const mix = mixOf(label);
    const purity = mix ? `纯度 ${(mix.purity * 100).toFixed(1)}%` : '纯度 —';
    return `<article class="cluster-card" data-mix="${label}" style="--c:${colorOf(label)}">
        <header><span class="cc-dot"></span><h4>簇 ${label}</h4>
          <span class="cc-size">${count} 张 · ${((count / p.point_count) * 100).toFixed(1)}%</span></header>
        <div class="cc-thumbs">${thumbs}</div>
        <footer><span>${purity}</span><span>平均成员概率 ${avg.toFixed(2)}</span></footer>
      </article>`;
  });

  if (p.summary.noise > 0) {
    const noise = buckets.get(-1) || [];
    const picked = noise.slice().sort((a, b) => p.outlier_scores[b] - p.outlier_scores[a]).slice(0, 6);
    const thumbs = picked.map((index) => `<img loading="lazy" src="${thumbUrl(index)}" alt="">`).join('');
    const worst = picked.length ? p.outlier_scores[picked[0]] : 0;
    cards.push(`<article class="cluster-card noise" data-mix="-1" style="--c:${NOISE}">
        <header><span class="cc-dot"></span><h4>噪声</h4>
          <span class="cc-size">${p.summary.noise} 张 · ${p.summary.noise_pct}%</span></header>
        <div class="cc-thumbs">${thumbs}</div>
        <footer><span>按 GLOSH 排序</span><span>最高 ${worst.toFixed(2)}</span></footer>
      </article>`);
  }

  return `<div class="result-summary">
      <div class="stat"><b>${p.summary.clusters}</b><span>簇</span></div>
      <div class="stat"><b>${p.point_count}</b><span>张图</span></div>
      <div class="stat"><b>${p.summary.noise}</b><span>噪声</span></div>
      <div class="stat"><b>${p.dim}</b><span>嵌入维度</span></div>
    </div>
    <div class="cluster-grid">${cards.join('')}</div>`;
}

/* ------------------------------------------------------------ 散点图 */

// 绘图区：底部要让出图例（约 22px）和播放控制条（约 32px）的高度——
// 这两块是浮在画布上的，留 18px 的话，点云最下面一排会被压在它们下面，看着像被切掉了。
// 第 2 步的散点和第 3 步垫底的 MST 是同一批点、同一张图，所以共用这一个边长：
// 两步之间只允许位置和透明度变，尺寸不变。原先垫底取的是树框短边的 0.72，
// 比第 2 步小一圈（实测 202px vs 344px），切过去像换了张缩略图。
// 上下的留白按第 3 步的树框算——那是两步里更紧的那个，用它当上限，垫底才不会撑出树框。
function figureSide(W, H) {
  const top = 36, bottom = 72, inset = 22;   // 与 treeBoxes() 保持一致
  return Math.max(40, Math.min(W - 36, H - top - bottom - inset));
}

function scatterGeometry(W, H) {
  const padTop = 14, padBottom = 52;
  const side = figureSide(W, H);
  const ox = (W - side) / 2;
  // 比散点区域还高时就贴着上沿摆，不把点推到标题底下
  const oy = padTop + Math.max(0, (H - padTop - padBottom - side) / 2);
  return { ox, oy, side };
}

/* ---- 缩放与平移（只作用于散点图：第 1/2/5/6 步） ---- */

function resetZoom() { state.zoom = { k: 1, tx: 0, ty: 0 }; }

// 当前这一步"实际的缩放倍数"：第 3 步量的是层次树的视野，第 4 步是凝聚树的视野，
// 其余步骤量的是散点——三套坐标系各存各的，混用会让视野凭空跳一格。
function activeZoomK() {
  if (state.step === 3) return treeZoom.k;
  if (state.step === 4) return condZoom.k;
  return state.zoom.k;
}

// 每一步各自记一份视野：从第 1 步放大盯着某个圆，切到第 5 步不该还停在那个圆上；
// 反过来，从第 3 步切回第 2 步，看到的就是离开时那一屏。
// 第 3 步的树用的是另一套 treeZoom，存在它自己身上，不经过这里；第 4 步是静态图。
const stepViews = new Map();

function saveStepView(step) {
  if (!state.payload || step === 3 || step === 4) return;
  stepViews.set(step, { k: state.zoom.k, tx: state.zoom.tx, ty: state.zoom.ty });
}

function restoreStepView(step) {
  const view = stepViews.get(step);
  if (!view) return false;
  state.zoom.k = view.k;
  state.zoom.tx = view.tx;
  state.zoom.ty = view.ty;
  clampZoom();                                   // 窗口尺寸变了也能压回合法范围
  return true;
}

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
  // 放大后点适当变大（最多 1.8 倍），否则散开后每个点只剩一两个像素，看不出簇内密度。
  // 第 3 步是拿这张图当底纹，点的大小不该跟着上一步的缩放走
  const zoomK = step === 3 ? 1 : state.zoom.k;
  const dotScale = Math.min(1.8, 1 + Math.log2(Math.max(1, zoomK)) * 0.28);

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
  buildHitGrid(p, toX, toY);
}

// 右上角的缩放状态：滚轮缩放、拖动平移、双击复位
function drawZoomHud(W, k) {
  const text = k > 1.001
    ? `缩放 ×${k.toFixed(1)} · 拖动平移 · 双击复位`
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

function drawEdges(p, geo, toX, toY, cull, g = ctx) {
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
    g.beginPath();
    for (let k = 0; k < edges.length; k += 1) {
      const t = (edges[k][2] - wMin) / span;
      const bucket = t < 0.45 ? 0 : t < 0.8 ? 1 : 2;
      if (bucket !== pass) continue;
      const x1 = toX(p.points[edges[k][0]][0]), y1 = toY(p.points[edges[k][0]][1]);
      const x2 = toX(p.points[edges[k][1]][0]), y2 = toY(p.points[edges[k][1]][1]);
      if (!onScreen(x1, y1, x2, y2)) continue;
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.strokeStyle = styles[pass].color;
    g.lineWidth = dense ? styles[pass].width * 0.7 : styles[pass].width;
    g.stroke();
    g.setLineDash([]);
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
  saved: null,            // 离开第 2 步时存下的现场（进度/倍速/是否在播/回看开关），回来原样还原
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

// 第 2 步和第 3 步共用同一条控制条：两屏的"播放"都是按距离顺序走一步，
// 只是走的东西不同（第 2 步长出边，第 3 步读出合并）。状态各存各的。
function syncAnimUi() {
  // 第 4 步也有一条控制条：它的时间轴是从「全体点一个块」到「判决上色」（t 0→1）。
  // 读数不写百分比——前 16% 在换屏、后 26% 在标数字，说 47% 没人知道画面上该是什么
  const onMorph = state.step === 4 && !!state.payload && !!state.payload.linkage;
  const a = state.step === 2 ? anim : state.step === 3 ? tree : null;
  const bar = $('anim-bar');
  const show = onMorph || (!!a && !!state.payload && a.total > 0);
  bar.hidden = !show;
  if (!show) return;
  if (onMorph) {
    const t = Math.max(0, Math.min(1, morph.t));
    const done = t >= 1 - 1e-6;
    const playing = morph.playing && morph.phase === 'morph';
    setText($('anim-play'), playing ? '‖ 暂停' : done ? '↻ 重播' : '▶ 播放');
    $('anim-play').disabled = skip.active || rewind.active;
    $('anim-prev').disabled = skip.active || rewind.active || t <= 1e-6;
    $('anim-next').disabled = skip.active || rewind.active || done;
    $('anim-prev').title = '回退 2%（B）';
    $('anim-next').title = '前进 2%（N）';
    setText($('anim-count'), buildPhaseLabel(t));
    setText($('anim-speed'), `${morph.speed}×`);
    const range = $('anim-range');
    range.disabled = skip.active || rewind.active;
    const pos = String(Math.round(t * 1000));
    if (range.value !== pos) range.value = pos;
    return;
  }
  $('anim-prev').title = '回退一条边（B）';
  $('anim-next').title = '前进一条边（N）';
  const done = a.idx >= a.total - 1e-9;
  // 反播期间这条时间线是自动的：拖滑块会和倒读抢 idx，而且"半压缩形态里的第 300 条"
  // 本身没有语义，所以整条控制条先锁住，播完立刻恢复。
  // 第 3 步的变形反播（morph）、2→1 / 3→2 的返程倒播（rewind）、跨步跳的逐级快进（skip）都算。
  const frozen = rewind.active || skip.active || (state.step === 3 && morph.playing);
  setText($('anim-play'), a.playing ? '‖ 暂停' : done ? '↻ 重播' : '▶ 播放');
  $('anim-play').disabled = frozen;
  $('anim-prev').disabled = frozen || a.idx <= 1e-9;
  $('anim-next').disabled = frozen || done;
  setText($('anim-count'), `${Math.floor(a.idx)} / ${a.total}`);
  setText($('anim-speed'), `${a.speed}×`);
  const range = $('anim-range');
  range.disabled = frozen;
  const pos = String(Math.round((a.idx / Math.max(1, a.total)) * 1000));
  if (range.value !== pos) range.value = pos;
}

// 进入第 2 步。第一次（以及换了数据/参数之后）一律从"一条都没连"开始——
// 树是这一步要现场长出来的东西，一进来就画好完整树等于把答案提前摆在桌上。
// 从别的步骤切回来则是另一回事：进度、倍速、回看开关、播放状态都接着上次，不用重播。
function animEnter(auto = false) {
  const p = state.payload;
  if (!p) return;
  if (anim.runId !== state.runId) {
    anim.runId = state.runId;
    anim.total = p.edges.length;
    // 5 万点时每条边都要占一帧，基准时长拉长到 12 秒，否则看起来就是刷屏
    anim.baseMs = p.point_count > 20000 ? 12000 : 7000;
    anim.saved = null;                    // 新一次运行，旧现场作废
  }
  const saved = anim.saved;
  anim.saved = null;
  anim.active = true;
  anim.edge.key = '';
  anim.dots.key = '';
  if (saved && !auto) {
    anim.idx = Math.min(saved.idx, anim.total);
    anim.speed = saved.speed;
    state.showFinalColors = saved.showFinalColors;
  } else {
    anim.idx = 0;
    state.showFinalColors = false;         // 空树 + 灰点 + 不借第 5 步的簇色
  }
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  syncAnimUi();
  // 从第 1 步往前走上来：这一步的动画当场播一遍，而不是摆一张要自己点播放的静止图
  if (auto) {
    anim.playing = true;
    anim.raf = requestAnimationFrame(animTick);
    return;
  }
  // 切走时还在播：回来接着播，而不是停在一个"看起来像卡住"的画面上
  if (saved && saved.playing && anim.idx < anim.total) {
    anim.playing = true;
    anim.raf = requestAnimationFrame(animTick);
  }
}

function animLeave() {
  anim.saved = state.payload
    ? { idx: anim.idx, speed: anim.speed, playing: anim.playing, showFinalColors: state.showFinalColors }
    : null;
  anim.playing = false;
  anim.lastTs = 0;
  cancelAnimationFrame(anim.raf);
  anim.edge.key = '';
  anim.dots.key = '';
  hideAnimHint();
}

function animToggle() {
  if (rewind.active || skip.active) return;       // 返程倒播 / 跨步快进期间不接管时间线
  if (state.step === 3) return treeToggle();
  if (state.step === 4) return morphToggle();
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
  if (rewind.active || skip.active) return;
  if (state.step === 3) return treeStepBy(delta);
  if (state.step === 4) return morphStepBy(delta);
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
  if (rewind.active || skip.active) return;
  if (state.step === 3) return treeSeek(ratio);
  if (state.step === 4) return morphSeek(ratio);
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
  if (state.step === 3) return treeCycleSpeed();
  if (state.step === 4) return morphCycleSpeed();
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

/* ------------------------------------------------------------ 第 3 步：MST → 层次树

   第 2 步建出来的 MST，和第 3 步的层次树，是同一件事的两种记录：
   第 k 小的边 = 第 k 次合并（实测 499 条边与 499 行 linkage 逐条对齐，偏差 0）。

   布景只有一种：MST 半透明垫在整幅画布后面，层次树铺满它。
   三版对比（上下 / 左右 / 叠加）里选叠加，因为这一屏要讲的是"两种记录对得上"，
   并排会让人先去看两块图各自的形状，叠起来才会发现它们量的是同一个数。

   播放的语义是"读边"，不是重新长一遍：MST 一进来就是完整的（上一步已经把它长完了），
   进度往前走一格，MST 上亮起第 k 条边，树上同时多出第 k 次合并。
   一个整数 k 同时驱动两侧，因为它们本来就是同一条边。 */

// 第 3 步自己的视野。key 与第 2 步的 state.zoom 分开存：两步量的是不同坐标系，
// 混用会让"在第 2 步放大盯着某个圆"污染这一屏的树。
const treeZoom = { k: 1, tx: 0, ty: 0 };
const TREE_ZOOM_MAX = 14;

// 第 4 步的视野。k/tx 在进入时从第 3 步继承一次（横向叶序已经统一，放大的位置该延续），
// ty 必须独立：两步的纵轴一个是 log 距离、一个是 λ，同一个像素偏移在两套量纲里不是一回事。
const condZoom = { k: 1, tx: 0, ty: 0 };

// 层次树 → 凝聚树。t=0 是第 3 步的完整树，t=1 是拆完、标完面积、判完色。
// catchup 是"第 3 步没读完就点下一步"时的补读阶段：先把剩下的合并快速补完，再开始变。
const morph = {
  t: 0, prog: 0, from: 0, to: 1,
  playing: false, raf: 0, lastTs: 0,
  durMs: 10000, baseDurMs: 10000, speed: 1, catchupMs: 420, catchup: 0, catchFrom: 0,
  // 变形过程中树该画到第几条合并。正播是完整树，反播第一段也是完整树，
  // 第二段才从这个数一路退回 targetIdx
  upto: 0,
  // 'morph' 变形 / 'unread' 倒读 / 'done' 停住。反播是这两段，正播只有第一段
  phase: 'done',
  targetIdx: 0,
  unreadProg: 0,
};

// 读边进度。第 2 步的 anim 是"边长出来"，这里是"边被读一遍"，两屏进度互不相干：
// 在第 2 步播到一半切过来，这里仍然从 0 开始（第一次进入时树是空的）。
const tree = {
  active: false,
  playing: false,
  idx: 0,                 // 已读边数，浮点（播放时按帧累积）
  total: 0,
  speed: 1,
  baseMs: 9000,
  runId: -1,
  saved: null,            // 离开第 3 步时存下的现场，回来原样还原
  raf: 0,
  lastTs: 0,
};

// 两处离屏缓存：MST 面板整层（点和边不随进度变），树线按"已读到第几行"增量追加。
// 5 万点时每帧重画整棵树会掉到个位数帧率，缓存之后每帧只剩两次 drawImage。
const mstLayer = { canvas: null, key: '' };
const treeLayer = { canvas: null, key: '', upto: 0 };

// 树的版面。这一屏只有一张图，所以树尽量占满：左边 52px 留给刻度值与竖排轴标题，
// 上边 6px、下边 16px 只是防止最高的那次合并顶到框线上。
// 底部 72px 让开播放控制条（实测高 49px，右下角 bottom:12）。
function treeBoxes(W, H) {
  const top = 36;
  const bottom = 72;
  const area = { x: 14, y: top, w: W - 28, h: H - top - bottom };
  return { tree: { x: area.x + 52, y: area.y + 6, w: area.w - 66, h: area.h - 22 } };
}

// MST 垫底用的方框：尺寸与第 2 步的散点完全一致（figureSide），位置也跟着对齐——
// 两张图之间只该发生"变淡 + 轻微下沉"，位置再挪一次就等于又跳了一下。
// 树框比画布窄（左边要让出刻度），所以横向优先按画布居中，装不下才退回树框居中。
function mstBox(tree, W, H) {
  const w = W || canvas.clientWidth;
  const h = H || canvas.clientHeight;
  const side = Math.max(40, Math.min(figureSide(w, h), tree.w, tree.h));
  const cx = (w - side) / 2;
  const x = cx >= tree.x - 0.5 && cx + side <= tree.x + tree.w + 0.5
    ? cx
    : tree.x + (tree.w - side) / 2;
  return { x, y: tree.y + (tree.h - side) / 2, w: side, h: side };
}

/* ---- 第 3 步的缩放：滚轮以鼠标为不动点，按住拖动平移，双击复位 ---- */

function resetTreeZoom() {
  treeZoom.k = 1;
  treeZoom.tx = 0;
  treeZoom.ty = 0;
}

function resetCondZoom() {
  condZoom.k = 1;
  condZoom.tx = 0;
  condZoom.ty = 0;
}

// 第 3 步和第 4 步共用这套缩放：都以鼠标为不动点、都用树的外框做支点，
// 只是各写各的偏移量（treeZoom / condZoom）。
function activeTreeZoom() {
  return state.step === 4 ? condZoom : treeZoom;
}

function clampTreeZoom() {
  const z = activeTreeZoom();
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (z.k <= 1.001) { z.k = 1; z.tx = 0; z.ty = 0; return; }
  const box = treeBoxes(W, H).tree;
  const hh = Math.max(40, box.h - 8);
  const pad = 60;                                  // 至少留这么多内容在画面里，不会划丢
  const yBottom = box.y + box.h;
  // 横轴向右增长、纵轴向上增长，所以两边的夹紧方向是反的：
  // 树的上沿在 yBottom - hh*k + ty，下沿在 yBottom + ty
  z.tx = Math.min(pad - box.x, Math.max(W - pad - (box.x + box.w * z.k), z.tx));
  z.ty = Math.min(H - pad - yBottom + hh * z.k, Math.max(pad - yBottom, z.ty));
}

function treeZoomAt(mx, my, deltaY) {
  const z = activeTreeZoom();
  const next = Math.min(TREE_ZOOM_MAX, Math.max(1, z.k * Math.exp(-deltaY * 0.0016)));
  if (Math.abs(next - z.k) < 1e-4) return;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const box = treeBoxes(W, H).tree;
  const yBottom = box.y + box.h;
  const ratio = next / z.k;
  // 鼠标所在的那一点在缩放前后停在原地：放大才不是"跳到别处"
  z.tx = mx - box.x - (mx - box.x - z.tx) * ratio;
  z.ty = my - yBottom - (my - yBottom - z.ty) * ratio;
  z.k = next;
  clampTreeZoom();
  scheduleRender();
}

// MST 面板的坐标映射。叠加这一屏里 MST 和树共用同一套视野（treeZoom）：
// 滚轮一次两层一起动，底纹才不会像一张贴纸浮在放大的树后面。
// 宽高不等时按短边取正方形——把 x、y 分别拉伸会把"边长 = 互达距离"这个前提毁掉，
// 而那是这一屏唯一还能被眼睛验证的东西。
function mstPanelMap(box, align, zoom = treeZoom, anchor = box) {
  const side = Math.max(40, Math.min(box.w, box.h));
  const ox = align === 'left' ? box.x + 6 : box.x + (box.w - side) / 2;
  const oy = box.y + (box.h - side) / 2;
  const { k, tx, ty } = zoom;
  // 支点必须是「树」的框：MST 只是垫在里面的小方块，拿它自己的左上角当支点，
  // 两层就会以不同的中心放大，画面立刻散架
  const yBottom = anchor.y + anchor.h;
  const px = (x) => anchor.x + (x - anchor.x) * k + tx;
  const py = (y) => yBottom + (y - yBottom) * k + ty;
  return {
    side,
    x: px(ox), y: py(oy), w: side * k, h: side * k,
    toX: (nx) => px(ox + nx * side),
    toY: (ny) => py(oy + ny * side),
  };
}

// MST 面板：点和边直接复用第 2 步的绘制函数，只换一套坐标映射。
function drawMstPanel(box, p, dim, align, g = ctx, ratio = 0, anchor = null) {
  const map = mstPanelMap(box, align, treeZoom, anchor || box);
  const W = canvas.clientWidth, H = canvas.clientHeight;

  g.save();
  g.globalAlpha = dim;
  g.strokeStyle = 'rgba(226,231,240,0.75)';
  g.lineWidth = 1;
  g.strokeRect(map.x + 0.5, map.y + 0.5, map.w - 1, map.h - 1);
  // 传 step=3 而不是 2：第 2 步的点是动画背景，刻意画淡；这里点是主体，要看得见
  // 点半径不跟着视野放大，否则 6 倍下每个点会涨成一坨
  paintDots(g, p, 3, map.toX, map.toY, W, H, ratio || undefined);
  drawEdges(p, { ox: map.x, oy: map.y, side: map.w }, map.toX, map.toY,
    { W, H, bold: true }, g);
  g.restore();

  return map;
}

// MST 面板整层缓存：进度只在"读第几条"上变，点云和 499 条边一帧都不会动。
// 缓存键带上画布尺寸与视野——拉窗口、缩放平移都要重建一次。
function mstPanelCanvas(p, box, dim, align, W, H) {
  const ratio = dpr();
  const pw = Math.round(W * ratio), ph = Math.round(H * ratio);
  if (!mstLayer.canvas) mstLayer.canvas = document.createElement('canvas');
  const layer = mstLayer.canvas;
  const key = `${state.runId}|${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.w)},${Math.round(box.h)}`
    + `|${dim}|${align}|${treeZoom.k.toFixed(4)}|${Math.round(treeZoom.tx)},${Math.round(treeZoom.ty)}`;
  if (layer.width !== pw || layer.height !== ph) {
    layer.width = pw;
    layer.height = ph;
    mstLayer.key = '';
  }
  if (mstLayer.key !== key) {
    const g = layer.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    drawMstPanel(box, p, dim, align, g, ratio, treeBoxes(W, H).tree);
    mstLayer.key = key;
  }
  return layer;
}

// 那条"正在读"的边。播过的那条画实线，暂停时下一条画虚线——
// 眼睛需要知道现在读到哪、下一条是谁，否则一串边读过去就只是一团在动。
function drawTreeEdgeMark(p, rect, upto) {
  if (upto <= 0 && !tree.active) return;
  const marks = [];
  if (upto > 0) marks.push([upto - 1, false]);
  if (!tree.playing && upto < tree.total) marks.push([upto, true]);
  for (const [index, pending] of marks) {
    const e = p.edges[Math.min(index, p.edges.length - 1)];
    if (!e) continue;
    const x1 = rect.toX(p.points[e[0]][0]), y1 = rect.toY(p.points[e[0]][1]);
    const x2 = rect.toX(p.points[e[1]][0]), y2 = rect.toY(p.points[e[1]][1]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.setLineDash(pending ? [5, 4] : []);
    ctx.strokeStyle = pending ? 'rgba(14,165,233,0.55)' : ANIM_CYAN;
    ctx.lineWidth = pending ? 1.8 : 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    // 最短的那几条边只有一两个像素长，光画线等于什么都没画；
    // 端点各套一个环，眼睛才找得到"这两点要连起来"
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      ctx.beginPath();
      ctx.arc(x, y, pending ? 7 : 2.6, 0, 6.2832);
      if (pending) {
        ctx.strokeStyle = 'rgba(14,165,233,0.8)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = ANIM_CYAN;
        ctx.fill();
      }
    }
  }
}

function panelTitle(text, x, y) {
  ctx.font = '11.5px ui-monospace, monospace';
  ctx.fillStyle = '#7d879c';
  ctx.fillText(text, x, y);
}

// 整屏只有一次绘制：底纹 MST → 树 → 正在读的那条边（必须最后画，否则被树线盖掉）
function drawTreeStep() {
  const p = state.payload;
  const { W, H } = beginCanvas();
  const box = treeBoxes(W, H).tree;
  const mst = mstBox(box);
  const upto = Math.min(tree.total, Math.floor(tree.idx));
  const treeTitle = `层次树 · ${upto} / ${p.linkage.length} 次合并`;

  // 叠加：MST 垫在树后面，所以先画 MST；高亮那条边要最后画，否则会被树线盖掉。
  // 两层共用 treeZoom，放大时一起放大——底纹不是贴纸，是同一张图的另一层。
  // 裁在框内：放大后点会溢出到刻度和标题上
  const clip = () => {
    ctx.beginPath();
    ctx.rect(box.x - 8, box.y - 6, box.w + 16, box.h + 12);
    ctx.clip();
  };
  ctx.save();
  clip();
  ctx.drawImage(mstPanelCanvas(p, mst, 0.32, 'center', W, H), 0, 0, W, H);
  ctx.restore();

  drawDendrogramIn(box, upto);

  ctx.save();
  clip();
  drawTreeEdgeMark(p, mstPanelMap(mst, 'center', treeZoom, box), upto);
  ctx.restore();

  // 标题和右上角的缩放提示共用一行，窄屏放不下时先砍"0.32 透明度垫底"这半句
  const full = `MST ${p.edges.length} 条边（0.32 透明度垫底） · ${treeTitle}`;
  ctx.font = '10.5px ui-monospace, monospace';
  const hintW = ctx.measureText(treeZoomHintText()).width;
  ctx.font = '11.5px ui-monospace, monospace';
  const room = box.w - hintW - 40;
  panelTitle(ctx.measureText(full).width > room ? treeTitle : full, box.x, box.y - 17);

  drawTreeHud(W, H, p, upto, box);
  drawTreeZoomHud(W, H);
  state.hitGrid = null;
  state.view = { box };
}

// 右上角的缩放状态。和散点那套分开写：这里的提示要说明"层级树"能被放大，
// 而不是笼统的"看簇内结构"——第 3 步还没有簇。
function treeZoomHintText() {
  const k = treeZoom.k;
  return k > 1.001
    ? `缩放 ×${k.toFixed(1)} · 拖动平移 · 双击复位`
    : '滚轮缩放·两层同步放大·双击复位';
}

function drawTreeZoomHud(W, H) {
  const k = treeZoom.k;
  const text = treeZoomHintText();
  ctx.font = '10.5px ui-monospace, monospace';
  const width = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillRect(W - width - 24, 2, width + 16, 18);
  ctx.fillStyle = k > 1.001 ? '#2f3a52' : '#8b96ab';
  ctx.textAlign = 'right';
  ctx.fillText(text, W - 16, 15);
  ctx.textAlign = 'left';
}

// 左下角的读边读数：第几次合并、把哪两块接上、合并高度是多少。
// 这些数字和第 4 步的 λ 是同一个东西的两种写法，写出来是为了让两屏能对上。
// 放左下而不是右下：右下角是播放控制条的位置，两边会打架。
function drawTreeHud(W, H, p, upto, box) {
  if (!tree.active || !tree.total) return;
  const parts = [`读边 ${upto}/${tree.total}`];
  let mergeText = '';
  if (upto > 0) {
    const [l, r, dist] = p.linkage[upto - 1];
    mergeText = `#${upto} 合并 ${l}∪${r}`;
    parts.push(mergeText);
    parts.push(`高度 ${fmt(dist, 3)}`);
    // 放大之后正在读的这次合并可能已经跑出视野：说出来，否则看着像动画停住了
    if (box && treeZoom.k > 1.001) {
      const y = dendroScale(p, box).toY(dist);
      if (y < box.y - 1) parts.push('↑ 已在视野上方');
      else if (y > box.y + box.h + 1) parts.push('↓ 已在视野下方');
    }
  } else {
    parts.push('还没开始读：树是空的');
  }
  if (tree.playing) parts.push(`${tree.speed}×`);

  ctx.font = '11px ui-monospace, monospace';
  // 控制条固定在右下角，读数只能用到它左边为止，否则窄屏会被盖掉
  const bar = $('anim-bar');
  const maxW = ((bar && !bar.hidden) ? bar.offsetLeft : W) - 26;
  let text = parts.join(' · ');
  // 放不下时先丢"合并 a∪b"：读边总数和高度才是这一屏要盯的两个数
  if (mergeText && ctx.measureText(text).width > maxW) {
    parts.splice(parts.indexOf(mergeText), 1);
    text = parts.join(' · ');
  }
  const tw = Math.min(ctx.measureText(text).width, maxW - 16);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(6, H - 30, tw + 16, 20);
  ctx.fillStyle = '#2f3a52';
  ctx.fillText(text, 13, H - 16);
}

/* ---- 读边动画的控制（和第 2 步的 anim 平行，共用底部那条控制条） ---- */

// 进入第 3 步。第一次（以及换了数据/参数之后）从"一条都没读"开始：树是空的，
// MST 完整地摆在那里——这正是上一节的结尾，接得上，又不剧透合并顺序。
function treeEnter(auto = false) {
  const p = state.payload;
  if (!p || !p.linkage) return;
  if (tree.runId !== state.runId) {
    tree.runId = state.runId;
    tree.total = p.linkage.length;
    // 5 万次合并，8 秒读完就是刷屏；点多了眼睛也跟不上，只能整体放慢
    tree.baseMs = p.point_count > 20000 ? 18000 : 9000;
    tree.saved = null;
    resetTreeZoom();               // 换了数据/参数，上一份数据看到的局部不再有意义
  }
  const saved = tree.saved;
  tree.saved = null;
  tree.active = true;
  tree.playing = false;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
  tree.idx = saved && !auto ? Math.min(saved.idx, tree.total) : 0;
  tree.speed = saved ? saved.speed : 1;
  // 从第 2 步往前走上来：读边当场开始，而不是等人去点播放
  if (auto) {
    tree.playing = true;
    tree.raf = requestAnimationFrame(treeTick);
    return;
  }
  if (saved && saved.playing && tree.idx < tree.total) {
    tree.playing = true;
    tree.raf = requestAnimationFrame(treeTick);
  }
}

function treeLeave() {
  tree.saved = state.payload ? { idx: tree.idx, speed: tree.speed, playing: tree.playing } : null;
  tree.playing = false;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
}

function treeToggle() {
  if (morph.playing || rewind.active || skip.active) return;                      // 反播期间这条时间线归 morph 独占
  if (state.step !== 3 || !state.payload || !tree.total) return;
  if (tree.playing) { treePause(); return; }
  if (tree.idx >= tree.total - 1e-9) {
    tree.idx = 0;          // 读完了再按：从头重读，树也清空重长
    treeLayer.key = '';
  }
  tree.active = true;
  tree.playing = true;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
  syncAnimUi();
  drawTreeStep();
  tree.raf = requestAnimationFrame(treeTick);
}

function treePause() {
  if (!tree.playing) return;
  tree.playing = false;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
  render();
}

function treeStepBy(delta) {
  if (morph.playing || rewind.active || skip.active) return;
  if (state.step !== 3 || !state.payload) return;
  if (tree.playing) {
    tree.playing = false;
    tree.lastTs = 0;
    cancelAnimationFrame(tree.raf);
  }
  tree.active = true;
  tree.idx = delta > 0
    ? Math.min(tree.total, Math.floor(tree.idx) + 1)
    : Math.max(0, Math.ceil(tree.idx) - 1);
  render();
}

function treeSeek(ratio) {
  if (morph.playing || rewind.active || skip.active) return;
  if (state.step !== 3 || !state.payload) return;
  tree.playing = false;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
  tree.active = true;
  tree.idx = Math.max(0, Math.min(1, ratio)) * tree.total;
  syncAnimUi();
  scheduleRender();
}

function treeCycleSpeed() {
  tree.speed = SPEEDS[(SPEEDS.indexOf(tree.speed) + 1) % SPEEDS.length];
  tree.lastTs = 0;
  syncAnimUi();
}

function treeTick(ts) {
  if (!tree.playing) return;
  const p = state.payload;
  if (!p || state.step !== 3) { tree.playing = false; return; }
  if (!tree.lastTs) tree.lastTs = ts;
  const dt = Math.min(80, ts - tree.lastTs);
  tree.lastTs = ts;
  const per = tree.baseMs / Math.max(1, tree.total);
  tree.idx = Math.min(tree.total, tree.idx + (dt / per) * tree.speed);
  drawTreeStep();                                    // 只重画画布，不动侧栏
  syncAnimUi();
  if (tree.idx >= tree.total) {
    tree.playing = false;
    tree.lastTs = 0;
    render();                                        // 收尾：完整树 + 侧栏
    return;
  }
  tree.raf = requestAnimationFrame(treeTick);
}

// 叶子顺序用后序遍历分配：保证每个子树的叶子连续，
// 否则每层合并都会横跨整个画面，画出来是一团乱线而不是树。
// 只跟这份数据有关，算一次就够——5 万点每帧重算是纯浪费。
function dendroXs(p) {
  if (p._dendroXs) return p._dendroXs;
  const n = p.point_count;
  const linkage = p.linkage;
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
  p._dendroXs = { xs, leafSpan: Math.max(1, counter - 1) };
  return p._dendroXs;
}

// 纵轴用对数刻度。这不是美化：这份数据 98% 的合并高度在 1.0 以下、最大却是 14.0，
// 线性轴会把 475 次合并压进底部 10 个像素——读边动画从头到尾只看到一条黑线在抖。
// 对数轴下每次合并都能分辨，而"高度仍然是那条边的长度"依然成立（单调映射，没有丢信息）。
//
// 视野（treeZoom）直接乘在这套映射上：横轴是叶子序号，纵轴是 log 高度。
// 所以放大之后刻度值会变（这一屏的纵轴范围不再是全体合并高度），
// 但"树高 = 互达距离"这个等式在任意缩放下都还成立——刻度是按可视窗口重新算的。
// 对数轴里没有 0，可叶子的高度恰恰就是 0（它还没跟任何东西合并过）。
// 如果底边直接压到最小合并高度，画面上就会出现自相矛盾的一屏：底边标着 0.005，
// 而全部叶子都站在底边——眼睛读出来是"这些叶子高度 0.005"。
// 所以底边单独留一条窄带代表真 0，带以上才是 [lo, hi] 的对数区间。
const ZERO_BAND = 0.05;

function dendroScale(p, box) {
  const linkage = p.linkage;
  if (!p._dendroY) {
    let lo = Infinity, hi = 0;
    for (const row of linkage) {
      if (row[2] > 0 && row[2] < lo) lo = row[2];
      if (row[2] > hi) hi = row[2];
    }
    if (!Number.isFinite(lo)) lo = 1e-3;
    p._dendroY = { lo: lo * 0.8, hi: Math.max(hi * 1.1, lo * 10) };
  }
  const { lo, hi } = p._dendroY;
  const span = Math.log(hi / lo);
  const { xs, leafSpan } = dendroXs(p);
  const { k, tx, ty } = treeZoom;
  const yBottom = box.y + box.h;
  // 顶部留 8px：最大的那次合并会顶到框线上，不留白就和面板标题叠在一起
  const hh = Math.max(40, box.h - 8);
  const toX = (node) => box.x + (xs[node] / leafSpan) * box.w * k + tx;
  // 叶子没有合并高度（dist = 0），落在基线；正的 dist 先跨过那条 0 带，再按对数往上
  const toY = (dist) => yBottom - (dist > 0
    ? ZERO_BAND + (1 - ZERO_BAND) * Math.log(dist / lo) / span
    : 0) * hh * k + ty;
  // 反解：这条像素行上对应多高的合并——动态刻度全靠它。落进 0 带里的一律当真 0
  const fromY = (y) => {
    const v = (yBottom + ty - y) / (hh * k);
    if (!(v > ZERO_BAND)) return 0;
    return lo * Math.exp(((v - ZERO_BAND) / (1 - ZERO_BAND)) * span);
  };
  return { lo, hi, toX, toY, fromY };
}

// 刻度值：在可视窗口里按 1 / 2 / 5 取，跨越数量级也对得上。
// 缩得越深，出现的值越细（0.1 → 0.02 → 0.005），这就是"刻度跟着缩放变"的实现。
function niceLogTicks(dLo, dHi, maxCount) {
  const out = [];
  if (!Number.isFinite(dLo) || !Number.isFinite(dHi) || !(dHi > dLo)) return out;
  const e0 = Math.floor(Math.log10(dLo));
  const e1 = Math.ceil(Math.log10(dHi));
  for (let e = e0; e <= e1; e += 1) {
    for (const m of [1, 2, 5]) {
      const v = m * Math.pow(10, e);
      if (v >= dLo && v <= dHi) out.push(v);
    }
  }
  if (out.length <= maxCount) return out;
  const stride = Math.ceil(out.length / maxCount);
  return out.filter((_, i) => i % stride === 0);
}

function fmtTick(v) {
  if (!(v > 0)) return '0';
  if (v >= 1) return String(v);
  const digits = Math.max(0, -Math.floor(Math.log10(v)));
  return v.toFixed(Math.min(6, digits));
}

// 只画 [from, to) 这几行合并。第 k 行就是第 k 次合并，所以"读到第几行"和
// "读到第几条边"是同一个数——树才可能一笔一笔跟着 MST 长出来。
function drawDendroLines(g, p, box, from, to) {
  const n = p.point_count;
  const linkage = p.linkage;
  const { toX, toY } = dendroScale(p, box);
  const end = Math.min(to, linkage.length);
  if (end <= from) return;
  g.beginPath();
  for (let k = from; k < end; k += 1) {
    const [l, r, dist] = linkage[k];
    const dl = l < n ? 0 : linkage[l - n][2];
    const dr = r < n ? 0 : linkage[r - n][2];
    const yl = toY(dl), yr = toY(dr), yc = toY(dist);
    const xl = toX(l), xr = toX(r);
    g.moveTo(xl, yl);
    g.lineTo(xl, yc);
    g.lineTo(xr, yc);
    g.lineTo(xr, yr);
  }
  g.strokeStyle = 'rgba(70,84,112,0.55)';
  g.lineWidth = n > 20000 ? 0.3 : n > 5000 ? 0.45 : 0.7;
  g.stroke();
}

// 树线缓存：只追加、不回退。进度前进时补画新增的几行，
// 拖动进度条往回拉、或者缩放了（坐标映射变了）才整层清掉重来。
function dendroCanvas(p, box, upto, W, H) {
  const ratio = dpr();
  const pw = Math.round(W * ratio), ph = Math.round(H * ratio);
  if (!treeLayer.canvas) treeLayer.canvas = document.createElement('canvas');
  const layer = treeLayer.canvas;
  const key = `${state.runId}|${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.w)},${Math.round(box.h)}`
    + `|${treeZoom.k.toFixed(4)}|${Math.round(treeZoom.tx)},${Math.round(treeZoom.ty)}`;
  const g = layer.getContext('2d');
  if (layer.width !== pw || layer.height !== ph) {
    layer.width = pw;
    layer.height = ph;
    treeLayer.key = '';
  }
  if (treeLayer.key !== key) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    treeLayer.key = key;
    treeLayer.upto = 0;
  }
  if (upto < treeLayer.upto) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    treeLayer.upto = 0;
  }
  if (upto > treeLayer.upto) {
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    // 放大之后树会伸出框外：裁掉，别让它画到刻度和标题上
    g.save();
    g.beginPath();
    g.rect(box.x, box.y, box.w, box.h);
    g.clip();
    drawDendroLines(g, p, box, treeLayer.upto, upto);
    g.restore();
    treeLayer.upto = upto;
  }
  return layer;
}

function drawDendrogramIn(box, upto) {
  const p = state.payload;
  const n = p.point_count;
  const linkage = p.linkage;
  const { toX, toY, fromY, lo } = dendroScale(p, box);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const yBottom = box.y + box.h;

  // 轴：左边一条竖线，底边一条横线。框本身不随缩放动——它标的是"屏幕"，不是数据
  ctx.strokeStyle = '#e3e7ef';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x, box.y);
  ctx.lineTo(box.x, yBottom);
  ctx.lineTo(box.x + box.w, yBottom);
  ctx.stroke();

  // 刻度按"当前可视窗口"重算：放大后旧刻度的值全跑出画面了，留着等于骗人。
  // 0 一定要单列出来：它不在对数区间里，但它是叶子的真实高度，也是底边那条线的含义。
  const dLo = fromY(yBottom), dHi = fromY(box.y + 8);
  const maxCount = Math.max(2, Math.floor(box.h / 46));
  const ticks = [0].concat(niceLogTicks(Math.max(lo, dLo), dHi, maxCount));
  const tickLabels = [];
  for (const dist of ticks) {
    const y = toY(dist);
    if (y < box.y - 1 || y > yBottom + 1) continue;
    // 极淡的横向网格：放大后树只剩几根线，没有网格判断不了自己在哪个高度
    ctx.strokeStyle = 'rgba(226,231,240,0.7)';
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    ctx.strokeStyle = '#e3e7ef';
    ctx.beginPath();
    ctx.moveTo(box.x - 4, y);
    ctx.lineTo(box.x, y);
    ctx.stroke();
    tickLabels.push([fmtTick(dist), y]);
  }
  if (!tickLabels.length) tickLabels.push(['—', yBottom]);

  // 轴标题：主词用"边长"——读这一步时脑子里想的就是"按边长合并"；
  // 括号里保留互达距离，否则会跟第 1/2 步的同一个量对不上号
  ctx.save();
  ctx.translate(box.x - 32, box.y + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '10.5px ui-monospace, monospace';
  ctx.fillStyle = '#9aa4b6';
  ctx.textAlign = 'center';
  ctx.fillText('MST 边长＝互达距离（对数刻度）', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  // 以下三样都画在框里：放大之后它们会伸出边界，必须先裁掉
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  // 树线：只画读到的那几行，其余留在缓存外面（所以树是"长"出来的）
  ctx.drawImage(dendroCanvas(p, box, upto, W, H), 0, 0, W, H);

  // 候选簇的出生高度：一律中性灰虚线，只说明"这里有个簇出生"。
  // 至于是不是被 stability 选中，第 4 步才揭晓——这一步不能用颜色替它回答。
  // 虚线跟着读边逐条浮现：还没读到的位置，此刻算法手里确实还没有这个簇。
  const curDist = upto > 0 ? linkage[upto - 1][2] : -1;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120,132,158,0.45)';
  ctx.beginPath();
  // 候选簇上百个时，整幅宽的虚线会糊成一片，退化成左侧一小段刻度
  const tick = p.clusters.length > 40 ? 14 : box.w;
  for (const cluster of p.clusters) {
    if (cluster.decision === 'root' || !cluster.birth_lambda) continue;
    const bornAt = 1 / cluster.birth_lambda;
    if (bornAt > curDist) continue;                 // 还没读到这个高度
    const y = toY(bornAt);
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + tick, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // 刚读到的那次合并：整段 U 形描青，这是"两条边接上了"最直接的证据
  if (upto > 0) {
    const [l, r, dist] = linkage[upto - 1];
    const dl = l < n ? 0 : linkage[l - n][2];
    const dr = r < n ? 0 : linkage[r - n][2];
    const xl = toX(l), xr = toX(r), yc = toY(dist);
    ctx.beginPath();
    ctx.moveTo(xl, toY(dl));
    ctx.lineTo(xl, yc);
    ctx.lineTo(xr, yc);
    ctx.lineTo(xr, toY(dr));
    ctx.strokeStyle = 'rgba(14,165,233,0.85)';
    ctx.lineWidth = upto === tree.total ? 1.6 : 2;
    ctx.stroke();
  }
  ctx.restore();

  // 刻度值最后画：树线和"候选簇出生"虚线都可能穿过它，先画会被压在下面糊掉
  ctx.font = '11px ui-monospace, monospace';
  for (const [label, y] of tickLabels) {
    const width = ctx.measureText(label).width;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(box.x + 1, y - 8, width + 8, 16);
    ctx.fillStyle = '#6b7488';
    ctx.fillText(label, box.x + 5, y + 3.5);
  }

  state.hitGrid = null;
  state.view = { box };
}

/* ---- 第 3 步：鼠标停在哪根线上，就报那次合并的距离 ----

   499 行细线叠在一起时，"这根线到底多高"根本指不出来：刻度只有一个，
   而要问的那根线不在刻度上。所以这里做命中检测——指到哪根就报哪根的数。
   高亮画在独立的 hover 层上，不重画整棵树（499 行一次重绘十几毫秒，鼠标一动就成幻灯片）。 */

// 每次合并底下有多少叶子：光给节点编号没人看得懂，给点数才有个规模感
function treeSizes(p) {
  if (p._sizes) return p._sizes;
  const n = p.point_count, L = p.linkage;
  const size = new Int32Array(2 * n - 1);
  size.fill(1, 0, n);
  for (let i = 0; i < L.length; i += 1) {
    const l = L[i][0], r = L[i][1];
    size[n + i] = (l < n ? 1 : size[l]) + (r < n ? 1 : size[r]);
  }
  p._sizes = size;
  return size;
}

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = x1 + t * dx - px, qy = y1 + t * dy - py;
  return Math.sqrt(qx * qx + qy * qy);
}

// 每次合并是「竖—横—竖」三段。5 万次合并时逐段算会拖慢鼠标，退化成只认中间那条横线：
// 密到那个程度竖线已经贴成一片，本来也指不准，而横线的高度正是要问的那个数。
function hitTreeLine(box, upto, mx, my) {
  const p = state.payload;
  if (!p || !p.linkage || upto <= 0) return null;
  const n = p.point_count, L = p.linkage;
  const { toX, toY } = dendroScale(p, box);
  const tol = 7;
  const full = upto <= 4000;
  let best = -1, bestD = tol;
  for (let k = 0; k < upto; k += 1) {
    const [l, r, dist] = L[k];
    const xl = toX(l), xr = toX(r), yc = toY(dist);
    const dy = my - yc;
    if (dy > -tol && dy < tol) {
      const dx = mx < xl ? xl - mx : mx > xr ? mx - xr : 0;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) { bestD = d; best = k; }
    }
    if (!full) continue;
    const dl = l < n ? 0 : L[l - n][2];
    const dr = r < n ? 0 : L[r - n][2];
    const d1 = segDist(mx, my, xl, toY(dl), xl, yc);
    if (d1 < bestD) { bestD = d1; best = k; }
    const d2 = segDist(mx, my, xr, yc, xr, toY(dr));
    if (d2 < bestD) { bestD = d2; best = k; }
  }
  return best < 0 ? null : best;
}

function drawTreeHoverMark(k, box) {
  const p = state.payload;
  const lctx = hoverCanvas();
  if (k === null || !p || !p.linkage[k]) return;
  const n = p.point_count, L = p.linkage;
  const [l, r, dist] = L[k];
  const dl = l < n ? 0 : L[l - n][2];
  const dr = r < n ? 0 : L[r - n][2];
  const { toX, toY } = dendroScale(p, box);
  const xl = toX(l), xr = toX(r), yc = toY(dist);
  lctx.save();
  lctx.beginPath();
  lctx.rect(box.x, box.y, box.w, box.h);
  lctx.clip();
  // 虚线一路拉到左轴：这个高度落在哪个刻度上就能直接读出来，不用凭眼睛估像素
  lctx.beginPath();
  lctx.setLineDash([4, 4]);
  lctx.moveTo(box.x, yc);
  lctx.lineTo(xl, yc);
  lctx.strokeStyle = 'rgba(232,89,12,0.45)';
  lctx.lineWidth = 1;
  lctx.stroke();
  lctx.setLineDash([]);
  lctx.beginPath();
  lctx.moveTo(xl, toY(dl));
  lctx.lineTo(xl, yc);
  lctx.lineTo(xr, yc);
  lctx.lineTo(xr, toY(dr));
  lctx.strokeStyle = 'rgba(232,89,12,0.95)';
  lctx.lineWidth = 2;
  lctx.stroke();
  lctx.restore();
}

function treeHoverTip(k) {
  const p = state.payload;
  const n = p.point_count;
  const dist = p.linkage[k][2];
  const size = treeSizes(p)[n + k];
  // 距离和 λ 是同一个数的两种写法，一起报出来，第 4 步那一屏才能接得上；
  // 主词写"边长"，跟纵轴对齐——它就是这条线的长度。
  // 注意别用"·"隔两个名字：中点是乘号，会被读成"边长×λ"
  return `<div>第 ${k + 1} 次合并 · ${size} 个点</div>
    <div class="tt-key">MST 边长（互达距离） <b>${fmt(dist, 4)}</b></div>
    <div class="tt-sub">λ = 1/边长 = ${fmt(1 / dist, 2)}</div>`;
}

// 第 3 步的卡片一律搁在指针上方：U 形高亮是从横线往下张开的，
// 卡片压在光标上会正好盖住左边那条竖线——想看的东西被自己挡住了。
function placeTip(tooltip, mx, my, rect, above) {
  tooltip.hidden = false;
  const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
  let left = above ? mx - tw / 2 : mx + 16;
  left = Math.max(6, Math.min(left, rect.width - tw - 8));
  let top = above ? my - th - 18 : my - th / 2;
  if (top < 6) top = my + 18;                     // 顶到上边就翻下去
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${Math.max(6, Math.min(top, rect.height - th - 8))}px`;
}

/* ------------------------------------------------------------ 第 4 步：层次树 → 凝聚树

   这两步画的是同一棵树，只是读法不同：第 3 步按合并高度（互达距离，对数轴）自下往上长，
   第 4 步按存活范围（λ = 1/距离）摊平，再按稳定性挑簇。
   所以过渡不是换一张图：同一批线条换纵轴、不够格的枝褪去、留下的骨架摊成条形。

   两棵树的内部节点编号不是同一套（500 点时 linkage 是 500–998、condensed 是 500–518），
   照编号连线会张冠李戴。这里靠叶子集合认人：统一叶序下每个子树的叶子是连续区间，
   (最小叶序, 最大叶序) 唯一确定一次合并，condensed 的每个簇于是都能找回自己的 linkage 节点。 */

function morphKey(a, b, n) { return a * (n + 1) + b; }

function morphIndex(p) {
  if (p._morph) return p._morph;
  const n = p.point_count;
  const L = p.linkage;
  const { xs, leafSpan } = dendroXs(p);

  // linkage 侧：每个节点覆盖的叶子区间
  const lo = new Int32Array(2 * n - 1);
  const hi = new Int32Array(2 * n - 1);
  for (let i = 0; i < n; i += 1) { lo[i] = xs[i]; hi[i] = xs[i]; }
  for (let i = 0; i < L.length; i += 1) {
    const nd = n + i;
    const a = L[i][0], b = L[i][1];
    lo[nd] = Math.min(lo[a], lo[b]);
    hi[nd] = Math.max(hi[a], hi[b]);
  }
  const bySpan = new Map();
  for (let i = 0; i < L.length; i += 1) bySpan.set(morphKey(lo[n + i], hi[n + i], n), n + i);

  // condensed 侧：同一套叶序下再算一遍区间。它的节点号另成一套，只能走 Map。
  const c = p.condensed;
  const kids = new Map();
  for (let i = 0; i < c.child.length; i += 1) {
    const par = c.parent[i];
    const bucket = kids.get(par);
    if (bucket) bucket.push(c.child[i]); else kids.set(par, [c.child[i]]);
  }
  const cLo = new Map(), cHi = new Map();
  let root = Infinity;
  for (const cluster of p.clusters) if (cluster.node < root) root = cluster.node;
  const stack = [[root, 0]];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    const node = frame[0];
    if (node < n) { cLo.set(node, xs[node]); cHi.set(node, xs[node]); stack.pop(); continue; }
    const list = kids.get(node) || [];
    if (frame[1] === 0) {
      frame[1] = 1;
      for (const kid of list) if (kid >= n) stack.push([kid, 0]);
      continue;
    }
    let a = Infinity, b = -Infinity;
    for (const kid of list) {
      const p0 = kid < n ? xs[kid] : cLo.get(kid);
      const p1 = kid < n ? xs[kid] : cHi.get(kid);
      if (p0 < a) a = p0;
      if (p1 > b) b = p1;
    }
    if (a === Infinity) { a = b = xs[node]; }
    cLo.set(node, a); cHi.set(node, b);
    stack.pop();
  }

  const clusterOf = new Map();
  for (const cluster of p.clusters) {
    if (cluster.node < n) continue;
    const c0 = cLo.get(cluster.node), c1 = cHi.get(cluster.node);
    if (c0 === undefined || c1 === undefined) continue;
    const lk = bySpan.get(morphKey(c0, c1, n));
    if (lk !== undefined) clusterOf.set(lk, cluster);
  }

  // 纵轴的两种位置。A = 第 3 步的 log 归一化高度（含那条 0 带），B = 第 4 步的 λ 归一化位置。
  // 两张表都预计算，每帧只做一次线性混合——5 万点也就不必逐行再算 log。
  if (!p._dendroY) {
    let dLo = Infinity, dHi = 0;
    for (const row of L) {
      if (row[2] > 0 && row[2] < dLo) dLo = row[2];
      if (row[2] > dHi) dHi = row[2];
    }
    if (!Number.isFinite(dLo)) dLo = 1e-3;
    p._dendroY = { lo: dLo * 0.8, hi: Math.max(dHi * 1.1, dLo * 10) };
  }
  const dLo = p._dendroY.lo, dHi = p._dendroY.hi;
  const dSpan = Math.log(dHi / dLo);
  let maxLambda = 1e-6;
  for (const cluster of p.clusters) {
    if (cluster.birth_lambda > maxLambda) maxLambda = cluster.birth_lambda;
  }
  maxLambda *= 1.08;

  const A = new Float32Array(2 * n - 1);
  const B = new Float32Array(2 * n - 1);
  for (let i = 0; i < L.length; i += 1) {
    const nd = n + i, d = L[i][2];
    A[nd] = d > 0 ? ZERO_BAND + (1 - ZERO_BAND) * Math.log(d / dLo) / dSpan : 0;
    // 非簇枝的目标用它自己的 1/d：整棵树共用一个 λ 映射，换轴时才不会散架。
    // 它们本来就要在 t 后段淡掉，精确与否不影响终态。
    B[nd] = 1 - Math.min(d > 0 ? 1 / d : maxLambda, maxLambda) / maxLambda;
  }
  // 簇节点改停在"出生"的位置。注意 birth λ 不是它自己的合并高度：
  // 500 点实测 501 号节点的集合对应 d=1.43，但 birth=0.193，0.699 反而是它两个孩子的出生 λ。
  for (const [lk, cluster] of clusterOf) {
    B[lk] = 1 - Math.min(cluster.birth_lambda || 0, maxLambda) / maxLambda;
  }

  p._morph = { xs, leafSpan, lo, hi, clusterOf, A, B, maxLambda, dLo, dHi, dSpan };
  return p._morph;
}

// 线性刻度：λ 轴是均匀的，log 那套 1/2/5 的取法在这里反而会给出 0.007 这种读不出来的数
function niceLinearTicks(vLo, vHi, maxCount) {
  const out = [];
  if (!Number.isFinite(vLo) || !Number.isFinite(vHi) || !(vHi > vLo)) return out;
  const raw = (vHi - vLo) / Math.max(1, maxCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  for (let v = Math.ceil(vLo / step - 1e-9) * step; v <= vHi + 1e-9; v += step) out.push(v);
  return out;
}

function morphSmooth(t, a, b) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

function morphLineWidth(n) {
  return n > 20000 ? 0.3 : n > 5000 ? 0.45 : 0.7;
}

function morphZoomHint(k, condensed) {
  if (k > 1.001) return `缩放 ×${k.toFixed(1)} · 拖动平移 · 双击复位`;
  // 反播回第 3 步的那一秒里画面由 drawMorph 接管，提示得跟着步骤换回"两层"
  return condensed ? '滚轮缩放·λ 轴同步放大·双击复位' : '滚轮缩放·两层同步放大·双击复位';
}

function morphZoomHud(W, k, condensed) {
  const text = morphZoomHint(k, condensed);
  ctx.font = '10.5px ui-monospace, monospace';
  const width = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillRect(W - width - 24, 2, width + 16, 18);
  ctx.fillStyle = k > 1.001 ? '#2f3a52' : '#8b96ab';
  ctx.textAlign = 'right';
  ctx.fillText(text, W - 16, 15);
  ctx.textAlign = 'left';
}

/* ------------------------------------------------------------ 第 4 步：按 λ 拆开

   旧版是一段「换轴 + 剪枝 + 摊平」的形态改写：整棵树先换刻度、480 根枝淡出、
   剩下 19 根 U 形先收成一点再张成横条。它在画面上得不到「取根 → 拆除 → 算面积」
   这条线，所以看起来是"莫名其妙出现了结果"。这一段废弃，换成按算法本身走：

     λ=0 时全体点是一个块 → 按 λ 从小到大一块一块拆 → 每拆一次分出新块、
     不够格的那部分甩成点线 → 每块围出的面积相加，就是 stability。

   横轴改成「点数比例」：父块按点数切给子块，块宽 ∝ 点数，于是
   「宽 × λ 高」与 stability 是同一个数，图形和右栏表格里的数字能对上。

   纵轴只画到「所有块都拆完」的那个 λ。再往下只剩单个点离开，λ 一直延伸到 9.5，
   把轴拉到 9.5 会把 9 次拆分挤进顶部 3%——那才是真的看不懂。代价是叶簇的块
   只能画到画布底边，所以底边给一个箭头，并标出它真正的死亡 λ。 */
function buildLayout(p) {
  if (p._build) return p._build;
  const n = p.point_count;
  const c = p.condensed;
  const info = new Map();
  for (const x of p.clusters) info.set(x.node, x);
  let rootNode = Infinity;
  for (const x of p.clusters) if (x.node < rootNode) rootNode = x.node;

  // 父 → 子行。凝聚树的一行 = 一次「某块掉出一部分」，λ 就是掉出的时刻
  const rows = new Map();
  for (let i = 0; i < c.parent.length; i += 1) {
    const par = c.parent[i];
    let arr = rows.get(par);
    if (!arr) { arr = []; rows.set(par, arr); }
    arr.push([c.lambda[i], c.child[i], c.size[i]]);
  }

  const items = new Map();
  const order = [];
  const { xs: leafXs, leafSpan } = dendroXs(p);
  const visit = (node) => {
    if (items.has(node)) return items.get(node);
    const cl = info.get(node);
    if (!cl) return null;
    const it = {
      node, size: cl.size, birth: cl.birth_lambda || 0,
      own: cl.own_stability || 0, sub: cl.subtree_stability || 0,
      cl, u0: 0, u1: 1, kids: [], end: cl.birth_lambda || 0, firstEnd: Infinity,
    };
    items.set(node, it);
    order.push(it);
    // 同一个 λ 上的多个子行归成一个事件；连续的点归成一撮，否则 5 万个点会拆成 5 万条边
    const list = (rows.get(node) || []).slice()
      .sort((a, b) => a[0] - b[0] || b[2] - a[2] || a[1] - b[1]);
    let i = 0;
    while (i < list.length) {
      const lam = list[i][0];
      let pts = 0, ptsLo = Infinity, ptsHi = -Infinity;
      const subs = [];
      while (i < list.length && Math.abs(list[i][0] - lam) <= Math.abs(lam) * 1e-9 + 1e-12) {
        if (list[i][1] >= n) subs.push(list[i]);
        else {
          pts += list[i][2] || 1;
          const xi = leafXs[list[i][1]];
          if (xi < ptsLo) ptsLo = xi;
          if (xi > ptsHi) ptsHi = xi;
        }
        i += 1;
      }
      subs.sort((a, b) => b[2] - a[2] || a[1] - b[1]);
      for (const [, child] of subs) {
        const kid = visit(child);
        if (kid) it.kids.push({ lam, size: kid.size, item: kid, u0: 0, u1: 0 });
      }
      if (pts > 0) it.kids.push({ lam, size: pts, item: null, u0: 0, u1: 0, leaf: ptsLo, leafLo: ptsLo, leafHi: ptsHi });
      if (lam > it.end) it.end = lam;
      if (lam < it.firstEnd) it.firstEnd = lam;
    }
    it.kids.sort((a, b) => a.lam - b.lam || b.size - a.size);
    return it;
  };

  const root = visit(rootNode);
  for (const it of items.values()) if (!Number.isFinite(it.firstEnd)) it.firstEnd = it.end;
  // 横向不按点数重新排，直接继承第 3 步的叶序。叶序是中序遍历，任何子树覆盖的叶子
  // 都是连续一段，所以「起点 = 最小叶子序号、宽度 = 点数 / 叶子总数」既对齐树、
  // 又保证父子可加（∑ 子宽 = 父宽），宽 × 高 仍然是 stability。
  (function place(it) {
    let a = Infinity;
    for (const kid of it.kids) {
      if (kid.item) { place(kid.item); kid.u0 = kid.item.u0; }
      else if (kid.leaf !== undefined) kid.u0 = kid.leaf / leafSpan;
      if (kid.u0 < a) a = kid.u0;
    }
    if (a === Infinity) a = 0;
    it.u0 = a;
    it.u1 = a + it.size / leafSpan;
    // 子树之和 = 每个子块「自己能达到的最好稳定性」之和，也就是 max(自己, 自己的子树)。
    // 直接累加 own + sub 会重复计入子树内部还没用掉的那部分，把子树算大、偏向拆得更碎，
    // 和库里的 working 值对不上。
    let sub = 0;
    for (const kid of it.kids) if (kid.item) sub += Math.max(kid.item.own, kid.item.sub);
    it.sub = sub;
  })(root);

  /* 每一块不是一个矩形，而是一段阶梯：λ 每走一步就有点掉出去（或分给子块），宽度跟着收窄。
     「n 点 × Δλ」逐层相加正好等于 stability（已核对：50 点那份 9 块全部逐位对上 own）。
     旧版只画了第一层（birth → 第一次掉点），剩下的寿命全留成空白——
     50 点那份「中间一大块空白」就是这么来的，不是数据的问题，是画错了。 */
  for (const it of items.values()) {
    const segs = [];
    const mid = (it.u0 + it.u1) / 2;
    let rem = it.size, lo = it.u0, lam0 = it.birth;
    for (const k of it.kids) {                        // 已按 λ 升序
      if (k.lam - lam0 > 1e-12 && rem > 0) {
        segs.push({ lam0, lam1: k.lam, size: rem, u0: lo, u1: lo + rem / leafSpan });
      }
      // 掉出去的那部分从哪一侧收：看它落在块的左半边还是右半边
      const km = k.item ? (k.item.u0 + k.item.u1) / 2
        : ((k.leafLo + k.leafHi + 1) / 2) / leafSpan;
      if (km < mid) lo += k.size / leafSpan;
      rem -= k.size;
      lam0 = k.lam;
    }
    it.segs = segs;
  }

  let axisMax = 1e-6;
  for (const x of p.clusters) if ((x.birth_lambda || 0) > axisMax) axisMax = x.birth_lambda;
  axisMax *= 1.08;
  // 所有块的寿命都在轴顶的 1.35 倍以内 → 把轴拉到它们全部画完（50 点那份正好如此：
  // 拉完没有一块被截断，▲ 也就不需要出现）。超过就保持原样，被截断的块用 ▲ 标出来——
  // 500 点那份叶簇能活到 λ≈9.5，拉过去会把所有拆分挤进顶部 8%。
  let maxEnd = 0;
  for (const it of items.values()) if (it.end > maxEnd) maxEnd = it.end;
  if (maxEnd <= axisMax * 1.35) axisMax = maxEnd * 1.02;

  // 事件表：每个非根簇的出生 λ，去重升序。拆除就是按这张表一格一格往下走
  const events = [];
  for (const it of order) {
    if (it === root) continue;
    if (!events.length || it.birth - events[events.length - 1] > Math.abs(it.birth) * 1e-9 + 1e-12) {
      events.push(it.birth);
    }
  }
  events.sort((a, b) => a - b);
  // 最后再留一格：最后一次拆分之后还要把各块画到轴底，
  // 否则扫描停在最后一个出生 λ 上，叶簇的长条永远差一截、底边的箭头也不出来
  const sweep = events.slice();
  if (!sweep.length || axisMax - sweep[sweep.length - 1] > 1e-9) sweep.push(axisMax);

  order.sort((a, b) => a.birth - b.birth || b.size - a.size);

  // excess of mass 的真实走法：从根开始，只问一句话——
  // 它的「子树之和」比「自身」大吗？大就拆开（自己作废，接着看孩子）；
  // 不大就选它，并且它的所有后代当场作废（父被选中，子不再单独成簇）。
  // 这就是为什么有些块虽然 own > sub 也没被选：它的祖先已经被选走了。
  // 判定结果直接取库里算好的 selected（后端调的就是 hdbscan 的 _select_clusters），
  // 不再自己用 own vs sub 重走：根块在 allow_single_cluster=False 下永远不会被选中，
  // 而有些数据（比如 50 张那份）根块的自身面积比子树之和还大，自己重走会把根判成 keep，
  // 整份数据当场坍成一个簇，和右侧表格、和第 5 步的标签全对不上。
  const judgeOrder = [];
  const verdictOf = new Map();
  (function walk(it) {
    const idx = judgeOrder.push(it) - 1;
    it.judgeAt = idx;
    if (it.cl.selected === true) {
      verdictOf.set(it.node, 'keep');
      (function absorb(x) {
        for (const kid of x.kids) if (kid.item) {
          verdictOf.set(kid.item.node, 'absorbed');
          kid.item.judgeAt = idx;
          absorb(kid.item);
        }
      })(it);
    } else {
      verdictOf.set(it.node, 'split');
      for (const kid of it.kids) if (kid.item) walk(kid.item);
    }
  })(root);

  let maxArea = 1;
  for (const it of order) maxArea = Math.max(maxArea, it.own, it.sub);

  /* ②生长的时间轴：λ 匀速推进在 500 点那份很自然，但 50 点这份所有候选簇都在 λ>1.7
     才出生，匀速会让「只有根块那一整片空白」吃掉 70% 的时间（3.4 秒里 2.4 秒只看一块灰板）。
     所以按出生 λ 分段：每段时长 = min(Δλ, 0.12·axisMax)，空段再长也不许独占画面，
     段内仍然匀速——λ 轴本身还是线性的，被压缩的只是时间。 */
  const lamKnots = [0, ...sweep];
  const lamCap = 0.12 * axisMax;
  const lamSeg = [];
  let lamTotal = 0;
  for (let i = 0; i < lamKnots.length - 1; i += 1) {
    const d = lamKnots[i + 1] - lamKnots[i];
    if (d <= 1e-9) continue;
    const w = Math.min(d, lamCap);
    lamSeg.push({ lam0: lamKnots[i], d, w, c0: lamTotal });
    lamTotal += w;
  }

  p._build = {
    root, items, order, events, sweep, axisMax, maxArea, judgeOrder, verdictOf,
    lamSeg, lamTotal,
  };
  return p._build;
}

/* 第 4 步分三段，演的是算法本身的执行顺序，不是两张图之间的形态插值：
   ① 分解（0 → 0.40）：第 3 步那棵树按边长从大到小一刀一刀拆开，拆完线就没了；
   ② 生长（0.40 → 0.74）：换成 λ 轴（0 在底），每个候选簇从底往上长到自己的死亡 λ，
      每一层是一个矩形（n 点 × Δλ），逐层相加就是 stability；
   ③ 判决（0.74 → 1）：逐块把「自身面积」和「子树面积之和」两根同尺度的条比高低。
   t=0 必须与第 3 步逐像素一致，否则反播落回第 3 步时会闪一下。 */
const S4 = { dec: 0.40, grow: 0.74 };

function s4Clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

// ①分解走到第几刀：linkage 的行号就是按高度升序排的，所以「倒着删行」
// 正好等于「从根往下逐层拆开」，一趟就能对上 λ 从小到大的顺序。
// 一刀一刀走，不按「这一刀看不看得见」加权——看得见的动作就该一刀一刀演出来。
function s4Upto(t) {
  const total = state.payload.linkage.length;
  return Math.round(total * (1 - s4Clamp(t / S4.dec)));
}

// ②生长的 λ 进度：按 λ 区间分段推进（见 buildLayout 里的 lamSeg）。
// 匀速推进会让「还没有任何候选簇出生」的那一大段独占画面；按事件等时长又会反过来，
// 让只占 4% 高度的一段吃掉 20% 的时间。分段 + 封顶两头都躲开。
function s4Lambda(t) {
  const B = buildLayout(state.payload);
  // 起点给 0.4% 的提前量：否则 t 正好等于 S4.dec 时所有块高度都是 0，画面只剩一根轴
  const q = s4Clamp((t - S4.dec + 0.004) / (S4.grow - S4.dec));
  if (!B.lamSeg.length || B.lamTotal <= 0) return q * B.axisMax;
  const target = q * B.lamTotal;
  let i = B.lamSeg.length - 1;
  while (i > 0 && B.lamSeg[i].c0 > target) i -= 1;
  const s = B.lamSeg[i];
  const f = s.w > 0 ? s4Clamp((target - s.c0) / s.w) : 1;
  return Math.min(B.axisMax, s.lam0 + f * s.d);
}

/* ① 在树上分解：树不动，行一刀一刀地少下去 */
function drawDecompose(t, W, H) {
  const p = state.payload;
  const box = treeBoxes(W, H).tree;
  const total = p.linkage.length;
  const upto = s4Upto(t);

  // MST 底纹与第 3 步同一张缓存图，一直淡着垫底——两屏之间只该换掉树线，不该换掉背景
  const mst = mstBox(box);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x - 8, box.y - 6, box.w + 16, box.h + 12);
  ctx.clip();
  ctx.drawImage(mstPanelCanvas(p, mst, 0.32, 'center', W, H), 0, 0, W, H);
  ctx.restore();

  drawDendrogramIn(box, upto);

  // 扫描线 + 读数：正在拆的那一刀，就是 upto-1 那一行的合并高度
  if (upto > 0 && upto < total) {
    const { toY } = dendroScale(p, box);
    const y = toY(p.linkage[upto - 1][2]);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(14,165,233,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    ctx.restore();
  }

  const left = total - upto;
  // 块数是可以数出来的：一棵树每切一刀就多一块，所以「切了 k 刀 = k+1 块」。
  // 之前这里用 λ 阈值反推「得到 K 个候选簇」，第 1 刀就报 4 个、第 10 刀报 18 个，
  // 而画面上只有 2 块、11 块——数字和画面差一截，这才是最怪的地方。
  const pieces = left + 1;
  panelTitle(`分解层次树 · 已拆 ${left} / ${total} 刀 · 已分成 ${pieces} 块`,
    box.x, box.y - 17);

  const txt = upto > 0
    ? `第 ${left} 刀 · 边长 ${fmt(p.linkage[upto - 1][2], 3)} · λ ${fmt(1 / p.linkage[upto - 1][2], 3)}`
    : '拆完了：树上不再有线';
  ctx.font = '10.5px ui-monospace, monospace';
  const tw = ctx.measureText(txt).width;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(box.x + box.w - tw - 14, box.y + 6, tw + 14, 19);
  ctx.fillStyle = '#2f3a52';
  ctx.fillText(txt, box.x + box.w - tw - 7, box.y + 19);

  // 拆完是 500 个碎片，下一屏却是 19 块。这句话从一开始就挂在读数下面，
  // 而不是等到最后一帧闪一下（那 17ms 谁也读不到）。
  // 候选簇要减掉根：根是整棵树，不是候选簇——右上角那个徽标也是这么算的，两处必须一致
  const cand = p.clusters.length - 1;
  const tip = `拆完 = ${total + 1} 个碎片 · 其中 ${cand} 个记成候选簇`;
  ctx.font = '10px ui-monospace, monospace';
  const tipW = ctx.measureText(tip).width;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(box.x + box.w - tipW - 12, box.y + 29, tipW + 12, 18);
  ctx.fillStyle = '#6b7488';
  ctx.fillText(tip, box.x + box.w - tipW - 6, box.y + 42);

  morphZoomHud(W, state.step === 3 ? treeZoom.k : condZoom.k, true);
  state.hitGrid = null;
  state.view = { box };
}


/* ②③ 换 λ 轴，块从底往上长，最后逐块判决 */
function drawGrow(t, a, W, H) {
  const p = state.payload;
  const B = buildLayout(p);
  const box = treeBoxes(W, H).tree;
  const zoom = condZoom;
  const k = zoom.k;
  const yBottom = box.y + box.h;
  const hh = Math.max(40, box.h - 8);
  const lamMax = B.axisMax;
  const lamNow = s4Lambda(t);
  // 轴在阶段①结束前就淡入完：拖到 30% 停下时该看到一条完整的 λ 轴，而不是半透明的一条
  const grow = morphSmooth(t, S4.dec - 0.02, S4.dec);
  const judgeP = s4Clamp((t - S4.grow) / (1 - S4.grow));
  const xOf = (u) => box.x + u * box.w * k + zoom.tx;
  const yOf = (lam) => yBottom
    - (Math.max(0, Math.min(lam, lamMax)) / lamMax) * hh * k + zoom.ty;

  ctx.globalAlpha = a * grow;
  ctx.strokeStyle = '#e3e7ef';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x, box.y);
  ctx.lineTo(box.x, yBottom);
  ctx.lineTo(box.x + box.w, yBottom);
  ctx.stroke();

  // λ 刻度：0 在底、往上增大，与第 3 步「越往上越远」方向一致（只是量纲换成密度）
  const lamOf = (y) => lamMax * ((yBottom + zoom.ty - y) / (hh * k));
  const lamA = Math.max(0, Math.min(lamOf(box.y + 8), lamOf(yBottom)));
  const lamB = Math.max(lamA, lamOf(box.y + 8), lamOf(yBottom));
  const maxTicks = Math.max(2, Math.floor(box.h / 46));
  const tickLabels = [];
  for (const lam of niceLinearTicks(lamA, Math.min(lamB, lamMax), maxTicks)) {
    const y = yOf(lam);
    if (y < box.y - 1 || y > yBottom + 1) continue;
    ctx.globalAlpha = a * grow * 0.6;
    ctx.strokeStyle = 'rgba(226,231,240,0.75)';
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    ctx.strokeStyle = '#e3e7ef';
    ctx.beginPath();
    ctx.moveTo(box.x - 4, y);
    ctx.lineTo(box.x, y);
    ctx.stroke();
    tickLabels.push([fmt(lam, 2), y]);
  }

  ctx.save();
  ctx.translate(box.x - 32, box.y + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '10.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa4b6';
  ctx.globalAlpha = a * grow;
  ctx.fillText('λ = 1/边长（往上越紧密）', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  // 判决游标：自底向上逐块判，一次只高亮一块
  const judgeAll = judgeP >= 0.999;
  const judgeIdx = judgeAll ? B.judgeOrder.length - 1
    : Math.min(B.judgeOrder.length - 1, Math.floor(judgeP * B.judgeOrder.length));
  const cursorItem = B.judgeOrder[judgeIdx];

  // 判决要让「比的是哪两块」直接长在图上：自身 = 当前块（靛蓝），
  // 子树 = 它上面那一摞全部后代（琥珀）。两个颜色只在判决时出现，判完就交还给结论色。
  const C_OWN = '#1e5fd0', C_SUB = '#d97706';
  const descSet = new Set();
  if (!judgeAll && judgeP > 0.001 && cursorItem) {
    (function collect(x) {
      for (const kid of x.kids) if (kid.item) { descSet.add(kid.item); collect(kid.item); }
    })(cursorItem);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  for (const it of B.order) {
    if (it.birth > lamNow + 1e-9 || !it.segs.length) continue;
    // 判决过了才敢上色：判之前一律中性灰，颜色是结论不是装饰
    const judging = !judgeAll && judgeP > 0.001;       // 生长阶段是 false，别把生长画面也压暗
    const judged = judgeAll || (it.judgeAt !== undefined && it.judgeAt < judgeIdx);
    const isCursor = judging && it === cursorItem;
    const isSub = descSet.has(it);
    const comparing = isCursor || isSub;
    const selected = B.verdictOf.get(it.node) === 'keep';
    // 比较中的两块用一对固定语义色，其余块压到只剩轮廓——
    // 19 块全用 0.22 铺开的话，颜色根本跳不出来。
    // 「自身」那一片常常很薄（根块 own=9.7 / 子树=291），所以它单独给更高的不透明度
    const col = isCursor ? C_OWN : isSub ? C_SUB
      : (judged && selected ? colorOf(it.cl.label) : '#6f7a90');
    let fillA, strokeA, strokeW, beamA, numA;
    if (isCursor) { fillA = 0.55; strokeA = 0.98; strokeW = 2; beamA = 0.9; numA = 0.95; }
    else if (isSub) { fillA = 0.30; strokeA = 0.95; strokeW = 1.1; beamA = 0.9; numA = 0.95; }
    else if (judging) {
      // 判决进行中：已判的块只留结论色的轮廓、填充让给蓝橙两块。
      // 调色板里本来就有一支 #f59f00，铺上淡填充会和「子树」的琥珀混成一片
      fillA = judged && selected ? 0.06 : 0.10;
      strokeA = judged && selected ? 0.9 : 0.42;
      strokeW = judged && selected ? 1.2 : 0.5;
      beamA = judged && selected ? 0.7 : 0.12;
      numA = judged && selected ? 0.8 : 0.15;
    } else if (judgeAll) {
      // 判决结束：颜色交还给结论，选中的块整块上色
      fillA = judged && selected ? 0.34 : 0.08;
      strokeA = judged && selected ? 0.9 : 0.35;
      strokeW = 0.5; beamA = 0.7; numA = 0.8;
    } else {
      // 生长阶段：还没判任何一块，保持原来那套中性铺色
      fillA = 0.22; strokeA = 0.6; strokeW = 0.7; beamA = 0.85; numA = 0.95;
    }

    // 一块 = 一摞阶梯：λ 每走一步就有点掉出去（或分给子块），宽度跟着收窄。
    // 每一层单独成一个矩形并写上「n 点 × Δλ = 面积」——面积在图上能自己验算，
    // 逐层相加就是这一块的 stability。旧版只画第一层，剩下的寿命全留成空白。
    let top = null;
    for (const sg of it.segs) {
      if (sg.lam0 > lamNow) break;
      const lam1 = Math.min(sg.lam1, lamNow);
      const yb = yOf(sg.lam0), yt = yOf(lam1);
      const hgt = yb - yt;
      if (hgt < 0.4) continue;
      const x0 = xOf(sg.u0), x1 = xOf(sg.u1);
      const w = x1 - x0;
      if (w < 0.4) continue;
      ctx.globalAlpha = a * grow * fillA;
      ctx.fillStyle = col;
      ctx.fillRect(x0, yt, w, hgt);
      ctx.save();
      // 只有「已经判过、并且判为拆开」的块才用虚线；正在比的、还没轮到判的一律实线
      if (judged && !selected && !comparing) ctx.setLineDash([3, 3]);
      ctx.globalAlpha = a * grow * strokeA;
      ctx.strokeStyle = col;
      ctx.lineWidth = strokeW;
      ctx.strokeRect(x0, yt, w, hgt);
      ctx.restore();

      const d = lam1 - sg.lam0;
      if (hgt >= 13 && w >= 30) {
        const txt = `${sg.size} 点 × ${fmt(d, 3)} = ${fmt(sg.size * d, 2)}`;
        ctx.font = '9.5px ui-monospace, monospace';
        if (ctx.measureText(txt).width <= w - 8) {
          ctx.globalAlpha = a * grow * numA;
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          const ty2 = (yt + yb) / 2 + 3;
          ctx.strokeText(txt, (x0 + x1) / 2, ty2);
          ctx.fillStyle = comparing ? '#1f2937' : judged && selected ? '#2f3a52' : '#7a8499';
          ctx.fillText(txt, (x0 + x1) / 2, ty2);
          ctx.textAlign = 'left';
        }
      }
      top = { yt, x0, x1 };
    }

    // 出生那一刻：一条横梁。它同时也是父块结束、子块开始的地方
    const bx0 = xOf(it.u0), bw = xOf(it.u1) - bx0;
    if (bw >= 0.4) {
      ctx.globalAlpha = a * grow * beamA;
      ctx.fillRect(bx0, yOf(it.birth) - 1.5, bw, 3);
    }
    // 活过画布顶边的块（叶簇会一路长到 λ≈9.5）：给个箭头，别让人以为它到此为止
    if (it.end > lamMax && lamNow >= lamMax - 1e-9 && top) {
      const cx = (top.x0 + top.x1) / 2;
      // 白底再画一遍：淡灰三角贴在浅灰块上根本看不见
      ctx.globalAlpha = a * grow * 0.9;
      for (const [c2, pad] of [['rgba(255,255,255,0.95)', 1.6], ['#5b657a', 0]]) {
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.moveTo(cx - 5 - pad, top.yt + 9);
        ctx.lineTo(cx + 5 + pad, top.yt + 9);
        ctx.lineTo(cx, top.yt + 1 - pad);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 当前正在长的那一刀：扫描线
  if (!judgeAll && lamNow > 0 && lamNow < lamMax) {
    const y = yOf(lamNow);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = 'rgba(14,165,233,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    ctx.restore();
  }

  // 判决卡片：固定钉在右上角，不跟着块跑——跟着跑会一直压住正在长的那一块。
  // 两根条共用一根尺子（全表最大面积），所以"谁长谁赢"是眼睛能直接判的
  if (judgeAll) {
    // 判完：卡片不留在"最后一块"上，换成整屏的结论
    const kept = B.order.filter((x) => B.verdictOf.get(x.node) === 'keep').length;
    const cardW = 244, cardH = 46;
    const cx0 = box.x + 8;
    const cy0 = box.y + 6;
    ctx.globalAlpha = a * 0.97;
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.fillRect(cx0, cy0, cardW, cardH);
    ctx.strokeStyle = 'rgba(203,211,225,1)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(cx0, cy0, cardW, cardH);
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = '#5b657a';
    ctx.fillText(`excess of mass 判定完成`, cx0 + 8, cy0 + 15);
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = '#2f3a52';
    ctx.fillText(`选中 ${kept} 块 · 其余作废`, cx0 + 8, cy0 + 33);
  } else if (judgeP > 0.001 && cursorItem) {
    const own = cursorItem.own, sub = cursorItem.sub;
    const win = own > sub + 1e-9;
    // 根块的自身面积可以比子树之和还大，照样必须拆——库里 allow_single_cluster=False，
    // 选了根就等于"整份数据是一个簇"。这种情况卡片得说出来，否则两根条和结论自相矛盾
    const rootSplit = cursorItem === B.root && !win;
    // 312：左边「判第 N / M 块 · K 个点」130px + 右边结论 140px，292 会顶在一起。
    // 窄窗口下不能比画布还宽
    const cardW = Math.min(312, box.w - 16), cardH = 58;
    // 钉左上：右上角是叶簇块一路长到顶边的地方，卡在那儿会把 ▲ 盖掉
    const cx0 = box.x + 8;
    const cy0 = box.y + 6;
    const maxLen = 92;
    // 比例尺按这一块自己的量级取：两根条里较长的那根占满。
    // 用全表最大面积会把小块压成 3px，什么都比不出来
    const scaleTo = Math.max(own, sub, 1e-9);
    const len = (v) => Math.max(2, (v / scaleTo) * maxLen);

    ctx.globalAlpha = a * 0.97;
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.fillRect(cx0, cy0, cardW, cardH);
    ctx.strokeStyle = 'rgba(203,211,225,1)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(cx0, cy0, cardW, cardH);

    // 第一行：判到第几块、这块多大，右边挂结论
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = '#5b657a';
    ctx.fillText(`判第 ${judgeIdx + 1} / ${B.judgeOrder.length} 块 · ${cursorItem.size} 个点`,
      cx0 + 8, cy0 + 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = win ? C_OWN : C_SUB;
    ctx.fillText(rootSplit ? '根块不参与选择 · 一定拆'
      : win ? '自身更大 · 选它（子块作废）' : '子树更大 · 拆开，继续判子块',
      cx0 + cardW - 8, cy0 + 15);
    ctx.textAlign = 'left';

    // 第二、三行：同尺度的两根条。条色 = 画布上的块色，眼睛能直接从条跳到色块
    ctx.font = '9.5px ui-monospace, monospace';
    ctx.fillStyle = C_OWN;
    ctx.fillText('自身', cx0 + 8, cy0 + 32);
    ctx.fillStyle = C_SUB;
    ctx.fillText('子树', cx0 + 8, cy0 + 47);
    ctx.fillStyle = C_OWN;
    ctx.fillRect(cx0 + 36, cy0 + 25, len(own), 7);
    ctx.fillStyle = C_SUB;
    ctx.fillRect(cx0 + 36, cy0 + 40, len(sub), 7);

    ctx.fillStyle = win ? C_OWN : '#7a8499';
    ctx.fillText(fmt(own, 1), cx0 + 36 + maxLen + 6, cy0 + 32);
    ctx.fillStyle = win ? '#7a8499' : C_SUB;
    ctx.fillText(fmt(sub, 1), cx0 + 36 + maxLen + 6, cy0 + 47);
  }
  ctx.restore();

  // 标题与读数
  const done = B.judgeOrder.slice(0, judgeIdx + (judgeAll ? 1 : 0));
  const kept = done.filter((x) => B.verdictOf.get(x.node) === 'keep').length;
  const title = judgeP <= 0.001
    ? `凝聚树 · ${state.payload.clusters.length - 1} 个候选簇 + 根 · 每层 = n 点 × Δλ = 面积`
    : `判决 excess of mass · 已判 ${done.length} / ${B.judgeOrder.length} · 选中 ${kept}`;
  ctx.globalAlpha = 1;
  panelTitle(title, box.x, box.y - 17);

  if (!judgeAll && lamNow > 0 && lamNow < lamMax) {
    const y = yOf(lamNow);
    const txt = `λ = ${fmt(lamNow, 3)} · 已长出 ${B.order.filter((x) => x.birth <= lamNow).length} / ${B.order.length} 块`;
    ctx.font = '10.5px ui-monospace, monospace';
    const tw = ctx.measureText(txt).width;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(box.x + box.w - tw - 14, y - 10, tw + 14, 19);
    ctx.fillStyle = '#2f3a52';
    ctx.fillText(txt, box.x + box.w - tw - 7, y + 4.5);
  }

  ctx.globalAlpha = 1;
  for (const [label, y] of tickLabels) {
    const labelW = ctx.measureText(label).width;
    ctx.globalAlpha = a * grow;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(box.x + 1, y - 8, labelW + 8, 16);
    ctx.fillStyle = '#6b7488';
    ctx.fillText(label, box.x + 5, y + 3.5);
  }
  ctx.globalAlpha = 1;

  morphZoomHud(W, k, true);
  state.hitGrid = null;
  state.view = { box };
}

function drawStep4(t, a, W, H) {
  if (t < S4.dec) drawDecompose(t, W, H);
  else drawGrow(t, a, W, H);
}

/* 第 4 步的画面由 t 一条时间轴决定：0 → 0.30 在树上分解、0.30 → 0.72 换 λ 轴上长、
   0.72 → 1 逐块判决。t=0 必须与第 3 步逐像素一致，否则反播落回第 3 步时会闪一下。 */
function drawMorph(t, upto) {
  const p = state.payload;
  if (!p || !p.linkage) return;
  if (t <= 1e-4) { drawTreeFrame(0, upto); return; }
  beginCanvas();
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  // ①的开头就是第 3 步那张画面，所以不做白幕：白幕只用在 ①→② 换轴那一瞬（见 drawGrow）
  const a = 1;
  drawStep4(t, a, W, H);
}

/* 第 3 步的那一帧。旧版变形用它做 t=0 的起点，现在只被 drawMorph 调用一次（t 传 0），
   用来给"树退场"提供画面。参数 t 保留是因为函数体里还有几处按 t 算透明度，
   t=0 时这些值恰好都是它们的初值，等价于一张完整的第 3 步。 */
function drawTreeFrame(t, upto) {
  const p = state.payload;
  if (!p || !p.linkage) return;
  const { W, H } = beginCanvas();
  const box = treeBoxes(W, H).tree;
  const m = morphIndex(p);
  const n = p.point_count;
  const L = p.linkage;
  const zoom = state.step === 3 ? treeZoom : condZoom;
  const k = zoom.k;
  const yBottom = box.y + box.h;
  const hh = Math.max(40, box.h - 8);
  const readTo = Math.min(L.length, upto === undefined ? Math.floor(tree.idx) : upto);
  const px = (pos) => box.x + (pos / m.leafSpan) * box.w * k + zoom.tx;
  const toX = (node) => px(m.xs[node]);
  const toY = (node) => yBottom - ((1 - t) * m.A[node] + t * m.B[node]) * hh * k + zoom.ty;

  // 底纹 MST：第 4 步没有它，所以在前 30% 里淡掉。t=0 时用的是第 3 步同一张缓存图，
  // 所以刚进第 4 步的第一帧与离开前那一帧是同一幅画面。
  const mstIn = 1 - t / 0.30;
  if (mstIn > 0.004) {
    const mst = mstBox(box);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x - 8, box.y - 6, box.w + 16, box.h + 12);
    ctx.clip();
    ctx.globalAlpha = Math.max(0, Math.min(1, mstIn));
    ctx.drawImage(mstPanelCanvas(p, mst, 0.32, 'center', W, H), 0, 0, W, H);
    ctx.restore();
  }
  // "刚读到的那条边"只属于第 3 步，t 一动就淡掉
  if (t < 0.12 && readTo > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x - 8, box.y - 6, box.w + 16, box.h + 12);
    ctx.clip();
    ctx.globalAlpha = 1 - t / 0.12;
    drawTreeEdgeMark(p, mstPanelMap(mstBox(box), 'center', treeZoom, box), readTo);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 轴：左边一条竖线、底边一条横线。框本身不随缩放动——它标的是屏幕，不是数据
  ctx.strokeStyle = '#e3e7ef';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x, box.y);
  ctx.lineTo(box.x, yBottom);
  ctx.lineTo(box.x + box.w, yBottom);
  ctx.stroke();

  const yTop = box.y + 8;
  const logIn = 1 - morphSmooth(t, 0.12, 0.42);
  const lamIn = morphSmooth(t, 0.28, 0.56);
  const maxTicks = Math.max(2, Math.floor(box.h / 46));
  const tickLabels = [];

  // 两套刻度交叉淡化。位置分别按 t=0 / t=1 的映射算死，中间不去插值——
  // 刻度值本身没有"中间态"，硬插只会给出 0.037 这种谁都不认的数。
  if (logIn > 0.004) {
    // 和第 3 步同一套映射（含 0 带），否则 t=0 那一帧的刻度和树线会对不上
    const atY = (y) => {
      const v = (yBottom + zoom.ty - y) / (hh * k);
      if (!(v > ZERO_BAND)) return 0;
      return m.dLo * Math.exp(((v - ZERO_BAND) / (1 - ZERO_BAND)) * m.dSpan);
    };
    const dTop = atY(yTop), dBottom = atY(yBottom);
    const ticks = [0].concat(niceLogTicks(Math.max(m.dLo, dBottom), dTop, maxTicks));
    for (const dist of ticks) {
      const v = dist > 0 ? ZERO_BAND + (1 - ZERO_BAND) * Math.log(dist / m.dLo) / m.dSpan : 0;
      const y = yBottom - v * hh * k + zoom.ty;
      if (y < box.y - 1 || y > yBottom + 1) continue;
      ctx.globalAlpha = logIn;
      ctx.strokeStyle = 'rgba(226,231,240,0.7)';
      ctx.beginPath();
      ctx.moveTo(box.x, y);
      ctx.lineTo(box.x + box.w, y);
      ctx.stroke();
      ctx.strokeStyle = '#e3e7ef';
      ctx.beginPath();
      ctx.moveTo(box.x - 4, y);
      ctx.lineTo(box.x, y);
      ctx.stroke();
      tickLabels.push([fmtTick(dist), y, logIn]);
    }
    ctx.globalAlpha = 1;
  }

  if (lamIn > 0.004) {
    const lamOf = (y) => m.maxLambda * (1 - (yBottom + zoom.ty - y) / (hh * k));
    const lamA = Math.max(0, Math.min(lamOf(yTop), lamOf(yBottom)));
    const lamB = Math.max(lamA, lamOf(yTop), lamOf(yBottom));
    const ticks = niceLinearTicks(lamA, Math.min(lamB, m.maxLambda), maxTicks);
    for (const lam of ticks) {
      const y = yBottom - (1 - Math.min(lam, m.maxLambda) / m.maxLambda) * hh * k + zoom.ty;
      if (y < box.y - 1 || y > yBottom + 1) continue;
      ctx.globalAlpha = lamIn;
      ctx.strokeStyle = 'rgba(226,231,240,0.7)';
      ctx.beginPath();
      ctx.moveTo(box.x, y);
      ctx.lineTo(box.x + box.w, y);
      ctx.stroke();
      ctx.strokeStyle = '#e3e7ef';
      ctx.beginPath();
      ctx.moveTo(box.x - 4, y);
      ctx.lineTo(box.x, y);
      ctx.stroke();
      tickLabels.push([fmt(lam, 2), y, lamIn]);
    }
    ctx.globalAlpha = 1;
  }
  if (!tickLabels.length) tickLabels.push(['—', yBottom, 1]);

  // 轴标题：两种量纲各写一句，交叉淡入淡出
  ctx.save();
  ctx.translate(box.x - 32, box.y + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '10.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa4b6';
  if (logIn > 0.004) {
    ctx.globalAlpha = logIn;
    ctx.fillText('MST 边长＝互达距离（对数刻度）', 0, 0);
  }
  if (lamIn > 0.004) {
    ctx.globalAlpha = lamIn;
    ctx.fillText('λ = 1/距离（越往下越紧密）', 0, 0);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.textAlign = 'left';

  /* ---- 树线 --*/
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  const skeleton = t > 1e-6;               // t=0 时整棵树一次画完，与第 3 步逐像素一致
  // 碎枝要早于条形退场：499 行细枝叠在一起，哪怕只剩 0.2 的透明度也是一整片灰，
  // 会把先长出来的条形糊住。留下的 18 根骨架单独画、不参与这次淡出。
  // 起点压在 0.56：0.55 那一帧是"整棵树已经换成 λ 轴、还一条没剪"，这一帧本身要看得清
  const fadeAll = 1 - morphSmooth(t, 0.56, 0.78);
  const width = morphLineWidth(n);

  if (fadeAll > 0.004) {
    ctx.beginPath();
    for (let i = 0; i < readTo; i += 1) {
      const nd = n + i;
      if (skeleton && m.clusterOf.has(nd)) continue;
      const l = L[i][0], r = L[i][1];
      const xl = toX(l), xr = toX(r), yc = toY(nd);
      ctx.moveTo(xl, toY(l));
      ctx.lineTo(xl, yc);
      ctx.lineTo(xr, yc);
      ctx.lineTo(xr, toY(r));
    }
    ctx.globalAlpha = fadeAll;
    ctx.strokeStyle = 'rgba(70,84,112,0.55)';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 候选簇的出生高度：第 3 步用中性灰虚线说明"这里有个簇出生"，是不是被 stability 选中
  // 要等第 4 步。这条虚线也随 t 淡出——换轴之后它标的位置已经不在那个高度上了。
  const dashIn = 1 - morphSmooth(t, 0.10, 0.34);
  if (dashIn > 0.004) {
    const curDist = readTo > 0 ? L[readTo - 1][2] : -1;
    const tick = p.clusters.length > 40 ? 14 : box.w;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(120,132,158,0.45)';
    ctx.globalAlpha = dashIn;
    ctx.beginPath();
    for (const cluster of p.clusters) {
      if (cluster.decision === 'root' || !cluster.birth_lambda) continue;
      const bornAt = 1 / cluster.birth_lambda;
      if (bornAt > curDist) continue;
      const y = yBottom - (Math.log(bornAt / m.dLo) / m.dSpan) * hh * k + zoom.ty;
      ctx.moveTo(box.x, y);
      ctx.lineTo(box.x + tick, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  // 刚读到的那次合并：整段 U 形描青。这是"两条边接上了"最直接的证据，只属于第 3 步
  if (readTo > 0 && t < 0.12) {
    const [l, r] = L[readTo - 1];
    ctx.beginPath();
    ctx.moveTo(toX(l), toY(l));
    ctx.lineTo(toX(l), toY(n + readTo - 1));
    ctx.lineTo(toX(r), toY(n + readTo - 1));
    ctx.lineTo(toX(r), toY(r));
    ctx.globalAlpha = 1 - t / 0.12;
    ctx.strokeStyle = 'rgba(14,165,233,0.85)';
    ctx.lineWidth = readTo === L.length ? 1.6 : 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 留下的 18 个簇节点：横梁收拢成一点、连到非簇子节点的竖线一起缩回，
  // 于是 U 形自己变成"父出生位置 → 子出生位置"的那条边——正是凝聚树的连接线。
  if (skeleton) {
    const fold = morphSmooth(t, 0.54, 0.80);
    ctx.strokeStyle = 'rgba(70,84,112,0.55)';
    ctx.lineWidth = width;
    for (const [nd, cluster] of m.clusterOf) {
      const i = nd - n;
      if (i >= readTo) continue;
      const l = L[i][0], r = L[i][1];
      const xl = toX(l), xr = toX(r), xm = (xl + xr) / 2, yc = toY(nd);
      const keepL = m.clusterOf.has(l) ? 1 : 1 - fold;
      const keepR = m.clusterOf.has(r) ? 1 : 1 - fold;
      if (keepL > 0.004) {
        ctx.globalAlpha = keepL;
        ctx.beginPath();
        ctx.moveTo(xl, yc);
        ctx.lineTo(xl, toY(l));
        ctx.stroke();
      }
      if (keepR > 0.004) {
        ctx.globalAlpha = keepR;
        ctx.beginPath();
        ctx.moveTo(xr, yc);
        ctx.lineTo(xr, toY(r));
        ctx.stroke();
      }
      if (fold < 0.996) {
        ctx.globalAlpha = 1 - fold;
        ctx.beginPath();
        ctx.moveTo(xl + (xm - xl) * fold, yc);
        ctx.lineTo(xr + (xm - xr) * fold, yc);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // 条形：从簇节点那一点向两侧长到真实成员跨度。选中与否到最后 15% 才揭晓——
  // 压缩阶段还没算 stability，颜色先出来等于把 EOM 的答案提前给了一半。
  const grow = morphSmooth(t, 0.54, 0.88);
  if (grow > 0.004) {
    const colorIn = morphSmooth(t, 0.84, 0.99);
    const barH = n > 20000 ? 2 : 4;
    for (const [nd, cluster] of m.clusterOf) {
      const y = toY(nd);
      const cx = px(m.xs[nd]);
      const x0 = cx + (px(m.lo[nd]) - cx) * grow;
      const x1 = cx + (px(m.hi[nd]) - cx) * grow;
      const left = Math.min(x0, x1);
      const span = Math.max(2, Math.abs(x1 - x0));
      ctx.globalAlpha = grow;
      ctx.fillStyle = 'rgba(150,160,180,0.4)';
      ctx.fillRect(left, y - barH / 2, span, barH);
      if (cluster.selected && colorIn > 0.004) {
        ctx.globalAlpha = colorIn;
        ctx.fillStyle = colorOf(cluster.label);
        ctx.fillRect(left, y - (barH + 1.5) / 2, span, barH + 1.5);
        if (span > 62 && colorIn > 0.9) {
          ctx.font = '10.5px ui-monospace, monospace';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.strokeText(`${cluster.size}`, left + span + 5, y + 3.5);
          ctx.fillStyle = '#3c4458';
          ctx.fillText(`${cluster.size}`, left + span + 5, y + 3.5);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 刻度值最后画：树线和网格都可能穿过它，先画会被压成一团糊
  ctx.font = '11px ui-monospace, monospace';
  for (const [label, y, alpha] of tickLabels) {
    ctx.globalAlpha = alpha;
    const labelW = ctx.measureText(label).width;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(box.x + 1, y - 8, labelW + 8, 16);
    ctx.fillStyle = '#6b7488';
    ctx.fillText(label, box.x + 5, y + 3.5);
  }
  ctx.globalAlpha = 1;

  /* ---- 标题与读数 --*/
  const titleA = 1 - morphSmooth(t, 0.12, 0.42);
  const titleB = morphSmooth(t, 0.58, 0.86);
  const full = `MST ${p.edges.length} 条边（0.32 透明度垫底） · 层次树 · ${readTo} / ${L.length} 次合并`;
  const shortTitle = `层次树 · ${readTo} / ${L.length} 次合并`;
  const condensedTitle = `压缩凝聚树 · 候选簇 ${p.clusters.length - 1} 个 · 选中 ${p.summary.clusters} 个`;
  ctx.font = '10.5px ui-monospace, monospace';
  const hintW = ctx.measureText(morphZoomHint(k, state.step === 4)).width;
  ctx.font = '11.5px ui-monospace, monospace';
  const room = box.w - hintW - 40;
  if (titleA > 0.004) {
    ctx.globalAlpha = titleA;
    panelTitle(ctx.measureText(full).width > room ? shortTitle : full, box.x, box.y - 17);
  }
  if (titleB > 0.004) {
    ctx.globalAlpha = titleB;
    panelTitle(condensedTitle, box.x, box.y - 17);
  }
  ctx.globalAlpha = 1;

  // 左下读数：第 3 步是"读到第几条边"，第 4 步是候选簇与跨度。两步统一到同一条基线，
  // 交叉淡化时文字不会上下跳一格。
  const hudA = 1 - morphSmooth(t, 0.10, 0.40);
  const hudB = morphSmooth(t, 0.80, 1);
  if (hudA > 0.004 && tree.active && tree.total) {
    ctx.save();
    ctx.globalAlpha = hudA;
    drawTreeHud(W, H, p, readTo, box);
    ctx.restore();
  }
  if (hudB > 0.004) {
    const text = `候选簇 ${p.clusters.length - 1} 个 · 选中 ${p.summary.clusters} 个 · 条形长度 = 成员跨度`;
    ctx.font = '11px ui-monospace, monospace';
    const textW = ctx.measureText(text).width;
    ctx.globalAlpha = hudB;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(6, H - 30, textW + 16, 20);
    ctx.fillStyle = '#2f3a52';
    ctx.fillText(text, 13, H - 16);
    ctx.globalAlpha = 1;
  }

  morphZoomHud(W, k, state.step === 4);

  // 只有还对不上时（补读阶段）才留提示，播完即撤
  if (morph.playing && morph.catchup > 0) {
    ctx.font = '10.5px ui-monospace, monospace';
    ctx.fillStyle = '#8b96ab';
    ctx.textAlign = 'right';
    ctx.fillText('补完剩余合并…', W - 16, 32);
    ctx.textAlign = 'left';
  }

  state.hitGrid = null;
  state.view = { box };
}

/* ---- 过渡的播放控制 ---- */

function reduceMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function morphStop() {
  morph.playing = false;
  morph.lastTs = 0;
  cancelAnimationFrame(morph.raf);
}

// 进入第 4 步。第 3 步若还没读完，先花 420ms 把剩下的合并补上——
// 直接拿完整树开始变，等于偷偷改掉观众刚才看到的状态。
function morphEnter() {
  const p = state.payload;
  if (!p || !p.linkage) return;
  if (!tree.total) {
    // 直接打开 ?step=4 时没有经过 treeEnter，读数要知道总数才写得出来
    tree.total = p.linkage.length;
    tree.active = true;
  }
  condZoom.k = treeZoom.k;
  condZoom.tx = treeZoom.tx;
  condZoom.ty = 0;                         // 纵轴量纲不同，偏移不能继承
  morph.from = 0;
  morph.to = 1;
  morph.t = 0;
  morph.prog = 0;
  morph.durMs = 10000;
  morph.catchFrom = Math.min(tree.idx, tree.total);
  morph.catchup = tree.total - Math.floor(tree.idx) > 0.5 ? morph.catchupMs : 0;
  morph.upto = tree.total;                 // 正播的终点是完整树
  morph.phase = 'morph';
  morph.targetIdx = tree.total;            // 正播没有倒读段
  morphStop();
  if (reduceMotion()) {
    tree.idx = tree.total;
    morph.t = 1;
    morph.prog = 1;
    morph.catchup = 0;
    return;
  }
  morph.playing = true;
  morph.raf = requestAnimationFrame(morphTick);
}

// 从第 4 步退回第 3 步：把正播走过的路倒着走一遍，两段。
// 正播是「36 补到 499 → 变形」，反播就是「变形回来 → 499 倒读回 36」，
// 少走哪一段都会让人觉得树凭空长满或者凭空消失。
// 第一段画的是完整树，所以读数、滑块也必须先站到 499——否则又是"画 499、写 36"。
function morphReverse() {
  const target = Math.floor(tree.idx);     // treeEnter 刚恢复好的进度，就是倒读的终点
  morph.from = 1;
  morph.to = 0;
  morph.t = 1;
  morph.prog = 0;
  morph.durMs = 6000;
  morph.catchup = 0;
  morph.phase = 'morph';
  morph.targetIdx = target;
  morph.unreadProg = 0;
  // 反播期间读边完全冻结：treeEnter 可能因为"离开时正在播"而恢复了 treeTick，
  // 那会和倒读抢 tree.idx。播完也停在 target，不替用户继续读。
  tree.playing = false;
  tree.lastTs = 0;
  cancelAnimationFrame(tree.raf);
  tree.idx = tree.total;
  morph.upto = tree.total;
  morphStop();
  if (reduceMotion()) {
    morph.t = 0;
    morph.phase = 'done';
    tree.idx = target;
    morph.upto = target;
    return;
  }
  morph.playing = true;
  morph.raf = requestAnimationFrame(morphTick);
}

// 播到一半被打断（切步骤、改参数重跑）：直接落到这个方向的终态，不在画布上留半成品。
// 反播的终态是"第 3 步离开时读到哪儿"，正播的终态是完整树——各自对应两段的尽头。
function morphSettle() {
  if (!morph.playing && morph.phase === 'done') return;
  if (morph.to === 0) {
    tree.idx = morph.targetIdx;
    morph.upto = morph.targetIdx;
    morph.t = 0;
  } else {
    tree.idx = tree.total;
    morph.upto = tree.total;
    morph.t = 1;
  }
  morph.phase = 'done';
  morphStop();
}

// 第 4 步的播放：从当前位置接着变；已经变完（或拖到了 1）就从头再变一次。
// 这条时间轴上只有一个量 t，所以"播放"和原来那个"重播变形"按钮是同一件事，
// 只是它现在长在控制条上——拖动和单步也能直接落到任意中间态。
// 控制条上的读数：百分比在这一步没有信息量，写「正在做哪件事」才有
function buildPhaseLabel(t) {
  const p = state.payload;
  if (!p || !p.condensed) return '—';
  if (t < S4.dec) {
    const total = p.linkage.length;
    return `分解 ${total - s4Upto(t)}/${total} 刀`;
  }
  const B = buildLayout(p);
  if (t < S4.grow) {
    const lam = s4Lambda(t);
    return `生长 ${B.order.filter((x) => x.birth <= lam + 1e-9).length}/${B.order.length} 块`;
  }
  const judgeP = s4Clamp((t - S4.grow) / (1 - S4.grow));
  const n = B.judgeOrder.length;
  const doneN = judgeP >= 0.999 ? n : Math.floor(judgeP * n);
  if (doneN >= n) return '判决完成';
  return `判决 ${doneN}/${n}`;
}

function morphToggle() {
  if (skip.active || rewind.active) return;
  if (!state.payload || state.step !== 4) return;
  if (morph.playing && morph.phase === 'morph') { morphPause(); return; }
  if (morph.t >= 1 - 1e-6) { morph.t = 0; morph.prog = 0; }
  morph.from = morph.t;
  morph.to = 1;
  morph.prog = 0;
  // 剩多少就走多久：从 0.6 接着变只该用四成时长，否则后半段会慢得拖沓
  morph.durMs = morph.baseDurMs * Math.max(0.08, 1 - morph.from);
  morph.catchup = 0;
  morph.upto = tree.total;                 // 第 4 步里树总是完整的
  morph.phase = 'morph';
  morph.targetIdx = tree.total;
  morphStop();
  if (reduceMotion()) { morph.t = 1; morph.prog = 1; render(); return; }
  morph.playing = true;
  morph.lastTs = 0;
  cancelAnimationFrame(morph.raf);
  syncAnimUi();
  morph.raf = requestAnimationFrame(morphTick);
}

function morphPause() {
  if (!morph.playing) return;
  morphStop();
  morph.phase = 'morph';                   // 停在中间态：此刻切走按"落终态"处理
  syncAnimUi();
  drawMorph(morph.t, tree.total);
}

// 拖动进度条：停手后直接把画面定在那一帧，不排队、不补播
function morphSeek(ratio) {
  if (skip.active || rewind.active) return;
  if (!state.payload || state.step !== 4) return;
  morphStop();
  morph.t = Math.max(0, Math.min(1, ratio));
  morph.from = morph.t;
  morph.to = 1;
  morph.prog = 0;
  morph.upto = tree.total;
  morph.phase = morph.t >= 1 - 1e-6 ? 'done' : 'morph';
  morph.targetIdx = tree.total;
  syncAnimUi();
  scheduleRender();
}

function morphStepBy(delta) {
  if (skip.active || rewind.active) return;
  if (!state.payload || state.step !== 4) return;
  morphSeek(morph.t + delta * 0.02);       // 一次 2%：1.8 秒的变形大约 36ms 一格
}

function morphCycleSpeed() {
  morph.speed = SPEEDS[(SPEEDS.indexOf(morph.speed) + 1) % SPEEDS.length];
  syncAnimUi();
}

function morphTick(ts) {
  if (!morph.playing) return;
  const p = state.payload;
  if (!p || (state.step !== 3 && state.step !== 4)) { morphStop(); return; }
  if (!morph.lastTs) morph.lastTs = ts;
  const dt = Math.min(80, ts - morph.lastTs);
  morph.lastTs = ts;

  if (morph.catchup > 0) {
    morph.catchup = Math.max(0, morph.catchup - dt);
    const done = 1 - morph.catchup / morph.catchupMs;
    tree.idx = morph.catchFrom + (tree.total - morph.catchFrom) * done;
    if (morph.catchup === 0) tree.idx = tree.total;
    drawMorph(0, Math.floor(tree.idx));
    morph.raf = requestAnimationFrame(morphTick);
    return;
  }

  // 第二段：树已经回到完整形态，再把它一条条读回去——这是"补完"的逆操作，
  // 时长也照搬同一个 catchupMs，5 万点下同样是一次快速擦除，正反一致。
  if (morph.phase === 'unread') {
    morph.unreadProg = Math.min(1, morph.unreadProg + dt / morph.catchupMs);
    tree.idx = morph.targetIdx + (tree.total - morph.targetIdx) * (1 - morph.unreadProg);
    drawMorph(0, Math.floor(tree.idx));
    syncAnimUi();
    if (morph.unreadProg >= 1) {
      tree.idx = morph.targetIdx;
      morph.upto = morph.targetIdx;
      morph.phase = 'done';
      morphStop();
      render();
      return;
    }
    morph.raf = requestAnimationFrame(morphTick);
    return;
  }

  morph.prog = Math.min(1, morph.prog + (dt / (morph.durMs / Math.max(0.1, morph.speed))));
  const eased = morph.prog * morph.prog * (3 - 2 * morph.prog);
  morph.t = morph.from + (morph.to - morph.from) * eased;
  drawMorph(morph.t, morph.upto);
  syncAnimUi();                            // 第 4 步的进度条就在这条时间轴上

  if (morph.prog >= 1) {
    morph.t = morph.to;
    // 变形到位之后还没完：反播要把正播补过的那些合并再退回去
    if (morph.phase === 'morph' && morph.to === 0 && morph.targetIdx < tree.total) {
      morph.phase = 'unread';
      morph.unreadProg = 0;
      morph.raf = requestAnimationFrame(morphTick);
      return;
    }
    morph.phase = 'done';
    morphStop();
    render();                              // 收尾：chips、侧栏、标题都换成终态
    return;
  }
  morph.raf = requestAnimationFrame(morphTick);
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
      <p class="hint">切到别的步骤再回到这里，进度、倍速、回看开关和视野都还在原处，不用重播一遍。</p>`;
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
      <p class="hint">按右下角播放，画面会<b>逐条读</b>上一步的边：MST 上亮起第 k 条，树上同时多出第 k 次合并。树不是重新长一遍，只是把同样的边换个方向记了一遍——<b>这棵树不包含任何新信息</b>。空格播放/暂停，N 下一条、B 上一条，进度条能拖到任意位置。</p>
      <p class="hint">虚线是每个候选簇"出生"的高度，会跟着读边一条条浮现——还没读到的高度，此刻算法手里确实还没有那个簇。这一步还不知道谁会留下，所以不上色。注意它们散落在不同高度：固定高度切一刀，必然会切错。</p>`;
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
      <p class="hint" style="margin-top:10px">"子树 &gt; 自身"的簇会被拆成子簇，这就是 excess of mass 的全部逻辑。</p>
      <p class="hint">画布上按右下角播放，能看到这个判决是怎么来的：先在树上把整棵树拆开，再从底往上把每个簇长出来（面积跟着累加），最后从根往下逐块比较、选中的上色。空格播放/暂停，N/B 前后各 2%，进度条能拖到任意位置。</p>`;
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
    if (event.key === 'ArrowRight') { gotoStep(state.step + 1); return; }
    if (event.key === 'ArrowLeft') { gotoStep(state.step - 1); return; }
    // 第 2 步的"长边"、第 3 步的"读边"、第 4 步的"变形"共用同一条控制条：
    // 空格播放/暂停，N 进一步，B 退一步（在 2/3 步是一整条边，在第 4 步是 2%）
    if ((state.step !== 2 && state.step !== 3 && state.step !== 4) || !state.payload) return;
    if (event.key === ' ') { event.preventDefault(); animToggle(); }
    else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); animStepBy(1); }
    else if (event.key === 'b' || event.key === 'B') { event.preventDefault(); animStepBy(-1); }
  });

  canvas.addEventListener('mousemove', (event) => {
    const tooltip = $('tooltip');
    if (drag || !state.payload || state.step === 4) {
      tooltip.hidden = true;
      clearHoverLayer();
      state.treeHover = null;
      return;
    }
    // 第 3 步：指到哪根线就报那次合并的距离。不指到时候卡片一律收起，
    // 否则一根线的高亮会跟着鼠标停在原地，看着像"选中"了它
    if (state.step === 3) {
      const area = canvas.getBoundingClientRect();
      const mx = event.clientX - area.left, my = event.clientY - area.top;
      const box = treeBoxes(canvas.clientWidth, canvas.clientHeight).tree;
      const upto = Math.min(tree.total, Math.floor(tree.idx));
      const k = tree.active ? hitTreeLine(box, upto, mx, my) : null;
      if (k === null) {
        tooltip.hidden = true;
        if (state.treeHover !== null) { state.treeHover = null; clearHoverLayer(); }
        return;
      }
      // 换了一根才重画图层：找最近线要扫全部行，在同一根上来回晃不必重算
      if (k !== state.treeHover) {
        state.treeHover = k;
        drawTreeHoverMark(k, box);
        tooltip.innerHTML = treeHoverTip(k);
      }
      placeTip(tooltip, mx, my, area, true);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left, my = event.clientY - rect.top;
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
    state.treeHover = null;
    clearHoverLayer();
  });

  // ---- 缩放：滚轮以鼠标为不动点，按住拖动平移，双击复位
  // 第 1/2/5/6 步作用于散点，第 3 步作用于层次树，第 4 步作用于凝聚树（三套视野各自独立）
  const zoomable = () => state.payload && state.step !== 3 && state.step !== 4;
  const treeZoomable = () => (state.step === 3 || state.step === 4)
    && !!state.payload && !!state.payload.linkage;
  canvas.addEventListener('wheel', (event) => {
    if (treeZoomable()) {
      event.preventDefault();
      // 第 3 步边播边缩放容易晃眼，而且 5 万点时时每一帧都要按新视野重建整层缓存。
      // 第 4 步不暂停：缩放只是套在外层的一台摄像机，中途放大正好能看清树是怎么被压扁的
      if (state.step === 3 && tree.playing) {
        tree.playing = false;
        tree.lastTs = 0;
        cancelAnimationFrame(tree.raf);
        showAnimHint('缩放 · 已暂停');
      }
      const rect = canvas.getBoundingClientRect();
      treeZoomAt(event.clientX - rect.left, event.clientY - rect.top, event.deltaY);
      // 缩放后那根高亮的坐标已经变了，留着就是画错位置
      state.treeHover = null;
      clearHoverLayer();
      $('tooltip').hidden = true;
      return;
    }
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
    if (event.button !== 0) return;
    if (treeZoomable()) {
      const z = activeTreeZoom();
      if (z.k <= 1.001) return;
      drag = { tree: true, x: event.clientX, y: event.clientY, tx: z.tx, ty: z.ty };
      canvas.style.cursor = 'grabbing';
      event.preventDefault();
      return;
    }
    if (!zoomable() || state.zoom.k <= 1.001) return;
    drag = { x: event.clientX, y: event.clientY, tx: state.zoom.tx, ty: state.zoom.ty };
    canvas.style.cursor = 'grabbing';
    $('tooltip').hidden = true;
    clearHoverLayer();
    event.preventDefault();                       // 拖动时不要选中文字/拖出图片
  });
  window.addEventListener('mousemove', (event) => {
    if (!drag) return;
    if (drag.tree) {
      const z = activeTreeZoom();
      z.tx = drag.tx + (event.clientX - drag.x);
      z.ty = drag.ty + (event.clientY - drag.y);
      clampTreeZoom();
      state.treeHover = null;
      clearHoverLayer();
      scheduleRender();
      return;
    }
    state.zoom.tx = drag.tx + (event.clientX - drag.x);
    state.zoom.ty = drag.ty + (event.clientY - drag.y);
    clampZoom();
    scheduleRender();
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    drag = null;
    canvas.style.cursor = activeZoomK() > 1.001 ? 'grab' : 'default';
  });
  canvas.addEventListener('dblclick', () => {
    if (treeZoomable()) {
      const z = activeTreeZoom();
      if (z.k <= 1.001) return;
      if (state.step === 4) resetCondZoom(); else resetTreeZoom();
      render();
      return;
    }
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

  // 簇的类别构成：图例、侧栏表格、高维结果卡片里带 data-mix 的元素，hover 才显示
  for (const host of [$('legend'), $('side-panel'), $('result-view')]) {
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
      clampTreeZoom();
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
