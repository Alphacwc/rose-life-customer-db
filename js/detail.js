/* ============================================================
 * detail.js — 学员详情页（schema 驱动）
 * 查看 / 编辑（管理员）/ 删除（管理员）/ 升单（管理员+销售）
 * 注册到 Router: Router.register('detail', render)
 * 全局对象：DetailPage
 * ============================================================ */
const DetailPage = (function () {
  let editing = false;
  let currentId = null;
  let consEditingId = null; // 台账记录编辑中 id（null = 新增态）

  function render(id) {
    currentId = id != null ? Number(id) : Router.getDetailId();
    const s = DB.getById(currentId);
    const root = document.getElementById('content-detail');
    if (!root) return;
    if (!s) {
      root.innerHTML = '<div class="page-header"><h1>学员详情</h1></div><div class="page-body"><p style="color:var(--text-tertiary);">未找到该学员</p></div>';
      return;
    }

    const canEdit = Auth.can('edit');
    const canDelete = Auth.can('delete');
    const canUpgrade = Auth.can('upgrade');
    const modIds = DB.visibleModuleIds(s);
    const lockedIds = DB.lockedModuleIds(s);

    const levelTag = s.level === 'A' ? 'tag-primary' : s.level === 'B' ? 'tag-rose' : s.level === 'C' ? 'tag-outline' : 'tag-outline';
    const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';

    // 操作按钮
    let actions = '';
    if (canDelete) actions += '<button class="btn btn-danger" onclick="DetailPage.deleteStudent()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>删除学员</button>';
    if (canEdit && !editing) actions += '<button class="btn btn-primary" onclick="DetailPage.startEdit()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>编辑学员</button>';
    if (editing) actions += '<button class="btn btn-primary" onclick="DetailPage.saveEdit()">保存</button><button class="btn btn-outline" onclick="DetailPage.cancelEdit()">取消</button>';
    actions += '<button class="btn btn-outline" onclick="CalendarPage.open(' + currentId + ')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>跟进日历</button>';
    actions += '<button class="btn btn-outline" onclick="Router.go(\'list\')">返回列表</button>';
    if (canUpgrade && s.courseType !== '39800') actions += '<button class="btn btn-primary" onclick="DetailPage.openUpgrade()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>升单为 39800 系统课</button>';

    // 顶部数据概览（仅 39800 有跨年对比条；5980 无序列数据，概览信息已在头部 meta 行展示）
    const ov = DB.getOverview(s);
    const overviewHtml = (ov.has && s.courseType === '39800') ? renderOverview(ov) : '';

    // 分组区块（按模块：已解锁模块全部渲染，锁定模块单独展示）
    const sections = renderModules(s, modIds, editing) + renderLocked(lockedIds, canUpgrade);

    root.innerHTML = '' +
      '<div class="page-header"><div style="display:flex;align-items:center;gap:12px;">' +
        '<button class="btn btn-ghost btn-sm" onclick="Router.go(\'list\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回学员列表</button>' +
        '<h1>学员详情</h1>' +
      '</div><div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="detail-header">' +
          '<div class="detail-avatar">' + (s.name ? s.name.charAt(0) : '?') + '</div>' +
          '<div class="detail-info-col">' +
            '<div class="detail-name-row">' +
              '<h2>' + (s.name || '未命名') + '</h2>' +
              consChipHtml(s, canEdit) +
              sessChipHtml(s) +
            '</div>' +
            '<div class="detail-meta">' +
              (s.level ? '<span class="tag ' + levelTag + '">' + s.level + '类 · ' + s.dealStatus + '</span>' : '<span class="tag tag-outline">' + s.dealStatus + '</span>') +
              '<span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span>' +
              (s.courseType === '39800' ? '<span class="tag tag-success">39800 已升级</span>' : '') +
              '<span class="meta-split"></span>' +
              '<span><span class="label">微信：</span><span class="value">' + (s.wxid || '-') + '</span></span>' +
              '<span><span class="label">加微信时间：</span><span class="value">' + (s.wechatDate || '-') + '</span></span>' +
              '<span><span class="label">上课时间：</span><span class="value">' + (s.classDate || '-') + '</span></span>' +
              '<span><span class="label">成交金额：</span><span class="value" style="color:var(--primary);font-weight:700;">¥' + Number(s.amount || 0).toLocaleString() + '</span></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="detail-actions">' + actions + '</div>' +
        (overviewHtml ? '<div class="detail-overview">' + overviewHtml + '</div>' : '') +
        sections +
      '</div>';
  }

  function infoItem(label, value) {
    return '<div class="info-item"><div class="label">' + label + '</div><div class="value">' + (value == null || value === '' ? '-' : escapeHtml(String(value))) + '</div></div>';
  }

  // 详情头部「消费总金额」胶囊：显示累计和，点击打开台账（受编辑权限影响增改删按钮）
  function consChipHtml(s, canEdit) {
    const total = DB.consTotal(s.id);
    const count = DB.getConsumptions(s.id).length;
    return '<div class="cons-chip" role="button" tabindex="0" title="' + (canEdit ? '点击查看 / 编辑消费记录' : '点击查看消费记录') + '" onclick="DetailPage.openLedger()">' +
      '<span class="cons-chip-label">消费总金额</span>' +
      '<span class="cons-chip-amount">¥' + Number(total).toLocaleString() + '</span>' +
      '<span class="cons-chip-hint">' + (count ? ('查看 ' + count + ' 笔记录 ›') : '点击添加记录 ›') + '</span>' +
    '</div>';
  }

  // 详情头部「剩余课时」步进器：显示剩余次数，− 扣1次 / + 补1次，数字可点改
  function sessChipHtml(s) {
    const n = DB.getSessions(s.id);
    return '<div class="sess-chip">' +
      '<span class="sess-chip-label">剩余课时</span>' +
      '<div class="sess-stepper">' +
        '<button class="sess-step-btn" type="button" title="扣 1 次课" onclick="DetailPage.stepSession(-1)">−</button>' +
        '<input class="sess-step-input" type="number" min="0" value="' + n + '" title="点击可修改剩余次数" onchange="DetailPage.setSession(this.value)">' +
        '<button class="sess-step-btn" type="button" title="补 1 次课" onclick="DetailPage.stepSession(1)">+</button>' +
      '</div>' +
      '<span class="sess-chip-unit">次</span>' +
    '</div>';
  }

  function editItem(f, val) {
    const v = val != null ? val : '';
    let input;
    if (f.type === 'select') {
      input = '<select class="value-input" data-key="' + f.key + '">' +
        f.options.map((o) => '<option value="' + o + '" ' + (v === o ? 'selected' : '') + '>' + o + '</option>').join('') + '</select>';
    } else if (f.type === 'textarea') {
      input = '<textarea class="value-input" data-key="' + f.key + '" rows="2">' + escapeHtml(String(v)) + '</textarea>';
    } else {
      const t = f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text';
      input = '<input class="value-input" data-key="' + f.key + '" type="' + t + '" value="' + escapeAttr(String(v)) + '">';
    }
    return '<div class="info-item"><div class="label">' + f.label + '</div>' + input + '</div>';
  }

  function escapeHtml(v) { return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escapeAttr(v) { return v.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // 渲染已解锁模块（每个模块 = 一个 Excel 表，含其全部表头分组）
  function renderModules(s, modIds, editing) {
    return modIds.map((mid) => {
      const mod = DB.getModule(mid);
      if (!mod) return '';
      const groupsHtml = mod.groups.map((g) => editing ? editGroup(s, g) : viewGroup(s, g)).join('');
      return '<div class="detail-module"><div class="section-title">' + mod.title + '</div>' + groupsHtml + '</div>';
    }).join('');
  }

  // 查看态：按 group.layout 渲染对照组件（标签一字不改）
  function viewGroup(s, g) {
    const title = '<div class="subsection-title">' + g.title + '</div>';
    let body = '';
    if (g.layout === 'series') body = viewSeries(s, g);
    else if (g.layout === 'distribution') body = viewDistribution(s, g);
    else if (g.layout === 'benchmark') body = viewBenchmark(s, g);
    else if (g.layout === 'cards') body = viewCards(s, g);
    else if (g.layout === 'steps') body = viewSteps(s, g);
    else if (g.layout === 'chain') body = viewChain(s, g);
    else body = '<div class="info-grid">' + g.fields.map((f) => infoItem(f.label, s.fields[f.key])).join('') + '</div>';
    return '<div class="detail-subsection">' + title + body + '</div>';
  }

  // 编辑态：分组输入框（对照组件在编辑时退化为分组输入，保持一致性）
  function editGroup(s, g) {
    const title = '<div class="subsection-title">' + g.title + '</div>';
    const body = '<div class="info-grid">' + g.fields.map((f) => editItem(f, s.fields[f.key])).join('') + '</div>';
    return '<div class="detail-subsection">' + title + body + '</div>';
  }

  // 时间序列：同维度字段聚成一组迷你柱（如 业绩 / 利润 / 到店）
  function viewSeries(s, g) {
    const bySeries = {};
    g.fields.forEach((f) => { const k = f.series || '__plain__'; (bySeries[k] = bySeries[k] || []).push(f); });
    return Object.keys(bySeries).map((sk) => {
      if (sk === '__plain__') return '<div class="info-grid">' + bySeries[sk].map((f) => infoItem(f.label, s.fields[f.key])).join('') + '</div>';
      const fs = bySeries[sk];
      const nums = fs.map((f) => parseFloat(s.fields[f.key])).filter((n) => !isNaN(n));
      const max = nums.length ? Math.max.apply(null, nums) : 0;
      const bars = fs.map((f, idx) => {
        const v = s.fields[f.key];
        const num = parseFloat(v);
        const pct = (!isNaN(num) && max > 0) ? Math.max(4, Math.round((num / max) * 100)) : 0;
        const cur = idx === fs.length - 1 ? ' is-current' : '';
        return '<div class="cmp-bar-row"><span class="cmp-bar-label">' + f.label + '</span>' +
          '<div class="cmp-bar-track"><div class="cmp-bar-fill' + cur + '" style="width:' + pct + '%"></div></div>' +
          '<span class="cmp-bar-val">' + (v == null || v === '' ? '-' : escapeHtml(String(v))) + '</span></div>';
      }).join('');
      return '<div class="cmp-series"><div class="cmp-series-cap">' + sk + '</div>' + bars + '</div>';
    }).join('');
  }

  // 层级分布：同档位字段聚成一条比例分布条（如 客户盘点 6 档）
  function viewDistribution(s, g) {
    const dist = g.fields.filter((f) => f.dist);
    if (!dist.length) return '<div class="info-grid">' + g.fields.map((f) => infoItem(f.label, s.fields[f.key])).join('') + '</div>';
    const nums = dist.map((f) => parseFloat(s.fields[f.key])).filter((n) => !isNaN(n));
    const total = nums.reduce((a, b) => a + b, 0);
    if (total <= 0) return '<div class="info-grid">' + dist.map((f) => infoItem(f.label, s.fields[f.key])).join('') + '</div>';
    const segs = dist.map((f, i) => {
      const v = parseFloat(s.fields[f.key]) || 0;
      const pct = Math.round((v / total) * 100);
      return '<div class="cmp-dist-seg" style="width:' + pct + '%;background:' + cmpDistColor(i, dist.length) + '" title="' + f.label + '：' + v + '"></div>';
    }).join('');
    const legend = dist.map((f) => {
      const v = parseFloat(s.fields[f.key]) || 0;
      const pct = total > 0 ? Math.round((v / total) * 100) : 0;
      return '<span class="cmp-dist-legend"><i style="background:' + cmpDistColor(dist.indexOf(f), dist.length) + '"></i>' + f.label.replace(/^.*— /, '') + ' ' + v + '（' + pct + '%）</span>';
    }).join('');
    return '<div class="cmp-dist"><div class="cmp-dist-bar">' + segs + '</div><div class="cmp-dist-legend-wrap">' + legend + '</div></div>';
  }

  function cmpDistColor(i, n) {
    const ramp = ['#6B1F2A', '#8C3A3E', '#A8585A', '#C38583', '#D9B1AC', '#EBD4CF', '#F3E2DD'];
    return ramp[i % ramp.length];
  }

  // 对标/强弱：左右双栏对照卡（如 核心优势 vs 现存弱点）
  function viewBenchmark(s, g) {
    const cards = g.fields.map((f) => {
      const v = s.fields[f.key];
      return '<div class="cmp-bench-card"><div class="cmp-bench-title">' + f.label + '</div><div class="cmp-bench-body">' + (v == null || v === '' ? '<span class="muted">-</span>' : escapeHtml(String(v))) + '</div></div>';
    }).join('');
    return '<div class="cmp-benchmark">' + cards + '</div>';
  }

  // 卡片簇：并列小卡（如 当前状态 / 最大痛点 / 升单三维 / 资源盘点）
  function viewCards(s, g) {
    const cards = g.fields.map((f) => {
      const v = s.fields[f.key];
      return '<div class="cmp-card"><div class="cmp-card-label">' + f.label + '</div><div class="cmp-card-val">' + (v == null || v === '' ? '<span class="muted">-</span>' : escapeHtml(String(v))) + '</div></div>';
    }).join('');
    return '<div class="cmp-cards">' + cards + '</div>';
  }

  // 学习轨迹：Day1-4 横向步骤条
  function viewSteps(s, g) {
    const steps = g.fields.map((f, i) => {
      const v = s.fields[f.key];
      return '<div class="cmp-step"><div class="cmp-step-dot">' + (i + 1) + '</div><div class="cmp-step-label">' + f.label + '</div><div class="cmp-step-val">' + (v == null || v === '' ? '<span class="muted">-</span>' : escapeHtml(String(v))) + '</div></div>';
    }).join('');
    return '<div class="cmp-steps">' + steps + '</div>';
  }

  // 过程链：动作→问题→结果→需求 纵向流向
  function viewChain(s, g) {
    const items = g.fields.map((f) => {
      const v = s.fields[f.key];
      return '<div class="cmp-chain-item"><div class="cmp-chain-label">' + f.label + '</div><div class="cmp-chain-val">' + (v == null || v === '' ? '<span class="muted">-</span>' : escapeHtml(String(v))) + '</div></div>';
    }).join('');
    return '<div class="cmp-chain">' + items + '</div>';
  }

  // 顶部「数据概览」：核心跨年指标前置（最新年份高亮，便于一眼看增长方向）
  function renderOverview(ov) {
    const series = ov.series.map((sr) => {
      const bars = sr.items.map((it, idx) => {
        const num = parseFloat(it.value);
        const pct = (!isNaN(num) && sr.max > 0) ? Math.max(4, Math.round((num / sr.max) * 100)) : 0;
        const lab = it.short || it.label;
        const cur = idx === sr.items.length - 1 ? ' is-current' : '';
        return '<div class="ov-bar-row"><span class="ov-bar-label">' + lab + '</span>' +
          '<div class="ov-bar-track"><div class="ov-bar-fill' + cur + '" style="width:' + pct + '%"></div></div>' +
          '<span class="ov-bar-val">' + (it.value == null || it.value === '' ? '-' : escapeHtml(String(it.value))) + '</span></div>';
      }).join('');
      return '<div class="ov-series"><div class="ov-series-cap">' + sr.label + '</div>' + bars + '</div>';
    }).join('');
    const stats = ov.stats.map((st) => '<div class="ov-stat"><div class="ov-stat-val">' + (st.value == null || st.value === '' || st.value === '-' ? '-' : escapeHtml(String(st.value))) + '</div><div class="ov-stat-label">' + st.label + '</div></div>').join('');
    const noSeries = ov.series.length === 0 ? ' no-series' : '';
    return '<div class="overview-strip' + noSeries + '"><div class="ov-series-wrap">' + series + '</div><div class="ov-stats">' + stats + '</div></div>';
  }

  // 渲染被锁定的模块（5980 课程尚不可见的 39800 模块）
  function renderLocked(lockedIds, canUpgrade) {
    if (!lockedIds || lockedIds.length === 0) return '';
    const items = lockedIds.map((mid) => {
      const mod = DB.getModule(mid);
      return '<span class="locked-mod-title">' + (mod ? mod.title : mid) + '</span>';
    }).join('');
    const btn = canUpgrade
      ? '<button class="btn btn-primary btn-sm" onclick="DetailPage.openUpgrade()">升级 39800 解锁</button>'
      : '';
    return '<div class="module-locked">' +
      '<div class="locked-head"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>该学员为 5980 课程，以下模块需升级 39800 后录入与查询</div>' +
      '<div class="locked-list">' + items + '</div>' + btn +
      '</div>';
  }

  function startEdit() { editing = true; render(currentId); }
  function cancelEdit() { editing = false; render(currentId); }

  function saveEdit() {
    const inputs = document.querySelectorAll('#content-detail .value-input');
    const fields = {};
    inputs.forEach((inp) => { fields[inp.dataset.key] = inp.value; });
    DB.update(currentId, { fields });
    editing = false;
    Toast.show('已保存修改', 'success');
    render(currentId);
  }

  function deleteStudent() {
    const s = DB.getById(currentId);
    if (!s) return;
    if (!confirm('确定删除学员「' + s.name + '」吗？此操作不可恢复。')) return;
    DB.remove(currentId);
    Toast.show('已删除学员 ' + s.name, 'success');
    Router.go('list');
  }

  function openUpgrade() {
    const s = DB.getById(currentId);
    if (!s) return;
    const card = document.getElementById('upgrade-student-card');
    if (card) {
      card.innerHTML = '<div class="avatar">' + (s.name ? s.name.charAt(0) : '?') + '</div>' +
        '<div><div style="font-weight:700;">' + s.name + '</div>' +
        '<div style="font-size:13px;color:var(--text-secondary);">当前：' + s.courseType + ' 课程 → 升级：39800 系统课</div></div>';
    }
    Modal.open('upgrade-modal');
  }

  function confirmUpgrade() {
    const s = DB.getById(currentId);
    if (!s) return;
    DB.upgradeTo39800(currentId);
    Modal.close('upgrade-modal');
    Toast.show('升单成功：' + s.name + ' 已升级为 39800 系统课', 'success');
    render(currentId);
  }

  // ---------- 上课剩余次数 ----------
  function stepSession(delta) {
    if (!Auth.can('edit')) { Toast.show('无编辑权限', 'error'); return; }
    const v = delta < 0 ? DB.deductSession(currentId) : DB.addSession(currentId);
    render(currentId);
    Toast.show((delta < 0 ? '已扣除 1 次课，' : '已补充 1 次课，') + '剩余 ' + v + ' 次', 'success');
  }

  function setSession(val) {
    if (!Auth.can('edit')) { Toast.show('无编辑权限', 'error'); return; }
    const v = DB.setSessions(currentId, val);
    render(currentId);
    Toast.show('剩余课时已设为 ' + v + ' 次', 'success');
  }

  // ---------- 消费台账 ----------
  function openLedger() {
    const s = DB.getById(currentId);
    if (!s) return;
    const title = document.getElementById('ledger-title');
    if (title) title.textContent = '消费台账 — ' + s.name;
    consEditingId = null;
    resetLedgerForm();
    renderLedger();
    refreshLedgerSub();
    Modal.open('ledger-modal');
  }

  function refreshLedgerSub() {
    const sub = document.getElementById('ledger-sub');
    if (sub) sub.innerHTML = '累计消费金额 <b class="ledger-total">¥' + Number(DB.consTotal(currentId)).toLocaleString() + '</b> · 共 ' + DB.getConsumptions(currentId).length + ' 笔';
  }

  function renderLedger() {
    const list = DB.getConsumptions(currentId);
    const box = document.getElementById('ledger-list');
    if (!box) return;
    const canEdit = Auth.can('edit');
    if (!list.length) {
      box.innerHTML = '<div class="ledger-empty">暂无消费记录，' + (canEdit ? '可在下方添加第一笔。' : '后续可由有编辑权限的账号补录。') + '</div>';
    } else {
      box.innerHTML = list.map((c) => {
        const acts = canEdit
          ? '<div class="ledger-item-actions">' +
              '<button class="btn btn-ghost btn-xs" type="button" onclick="DetailPage.editConsRecord(' + c.id + ')">编辑</button>' +
              '<button class="btn btn-danger-ghost btn-xs" type="button" onclick="DetailPage.deleteConsRecord(' + c.id + ')">删除</button>' +
            '</div>'
          : '';
        return '<div class="ledger-item' + (consEditingId === c.id ? ' is-editing' : '') + '">' +
          '<div class="ledger-item-date">' + (c.date || '-') + '</div>' +
          '<div class="ledger-item-amount">¥' + Number(c.amount || 0).toLocaleString() + '</div>' +
          '<div class="ledger-item-note">' + (c.note ? escapeHtml(String(c.note)) : '<span class="muted">—</span>') + '</div>' +
          acts +
        '</div>';
      }).join('');
    }
    const form = document.getElementById('ledger-form');
    if (form) form.style.display = canEdit ? '' : 'none';
  }

  function resetLedgerForm() {
    const dateEl = document.getElementById('ledger-date');
    if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().slice(0, 10);
    const amtEl = document.getElementById('ledger-amount');
    const noteEl = document.getElementById('ledger-note');
    if (amtEl) amtEl.value = '';
    if (noteEl) noteEl.value = '';
    const saveBtn = document.getElementById('ledger-save');
    const cancelBtn = document.getElementById('ledger-cancel');
    if (saveBtn) saveBtn.textContent = '添加记录';
    if (cancelBtn) cancelBtn.style.display = 'none';
  }

  function saveConsRecord() {
    const dateEl = document.getElementById('ledger-date');
    const amtEl = document.getElementById('ledger-amount');
    const noteEl = document.getElementById('ledger-note');
    const amount = parseFloat(amtEl.value);
    if (isNaN(amount) || amount <= 0) { Toast.show('请输入有效金额', 'error'); return; }
    const date = dateEl.value || new Date().toISOString().slice(0, 10);
    const note = noteEl.value.trim();
    if (consEditingId) {
      DB.updateConsumption(consEditingId, { date: date, amount: amount, note: note });
      Toast.show('已更新该笔消费', 'success');
    } else {
      DB.addConsumption(currentId, { date: date, amount: amount, note: note });
      Toast.show('已添加消费记录', 'success');
    }
    consEditingId = null;
    resetLedgerForm();
    render(currentId); // 刷新详情头部累计金额
    renderLedger();
    refreshLedgerSub();
  }

  function editConsRecord(id) {
    const rec = DB.getConsumptions(currentId).find((c) => Number(c.id) === Number(id));
    if (!rec) return;
    consEditingId = Number(id);
    document.getElementById('ledger-date').value = rec.date || '';
    document.getElementById('ledger-amount').value = rec.amount || '';
    document.getElementById('ledger-note').value = rec.note || '';
    const saveBtn = document.getElementById('ledger-save');
    const cancelBtn = document.getElementById('ledger-cancel');
    if (saveBtn) saveBtn.textContent = '保存修改';
    if (cancelBtn) cancelBtn.style.display = '';
    renderLedger();
  }

  function cancelConsEdit() {
    consEditingId = null;
    resetLedgerForm();
    renderLedger();
  }

  function deleteConsRecord(id) {
    if (!confirm('确定删除这笔消费记录吗？此操作不可恢复。')) return;
    DB.removeConsumption(id);
    Toast.show('已删除该笔消费记录', 'success');
    render(currentId);
    renderLedger();
    refreshLedgerSub();
  }

  return { render, startEdit, cancelEdit, saveEdit, deleteStudent, openUpgrade, confirmUpgrade,
    stepSession, setSession,
    openLedger, renderLedger, saveConsRecord, editConsRecord, cancelConsEdit, deleteConsRecord };
})();

Router.register('detail', (id) => DetailPage.render(id));
