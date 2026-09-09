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
    // ID 是 PostgreSQL UUID 字符串（如 "550e8400-e29b-41d4-a716-446655440000"），保持字符串不要用 Number() 转换
    currentId = id != null ? String(id) : Router.getDetailId();
    const root = document.getElementById('content-detail');
    if (!root) return;
    try {
      _renderImpl(currentId);
    } catch (e) {
      console.error('[DetailPage] 渲染出错', e);
      root.innerHTML = '<div class="page-header"><h1>学员详情</h1></div><div class="page-body"><p style="color:var(--error,#c00);">页面渲染异常：' + escapeHtml((e && e.message) || String(e)) + '</p><p style="margin-top:12px;"><button class="btn btn-outline" onclick="Router.go(\'list\')">返回列表</button></p></div>';
    }
  }

  function _renderImpl(id) {
    const root = document.getElementById('content-detail');
    if (!root) return;
    const s = DB.getById(id);
    if (!s) {
      root.innerHTML = '<div class="page-header"><h1>学员详情</h1></div><div class="page-body"><p style="color:var(--text-tertiary);">未找到该学员（ID: ' + escapeHtml(String(id)) + '）</p><p style="margin-top:12px;"><button class="btn btn-outline" onclick="Router.go(\'list\')">返回列表</button></p></div>';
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
    actions += '<button class="btn btn-outline" onclick="CalendarPage.open(\'' + currentId + '\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>跟进日历</button>';
    actions += '<button class="btn btn-outline" onclick="Router.go(\'list\')">返回列表</button>';
    if (canUpgrade && s.courseType !== '39800') actions += '<button class="btn btn-primary" onclick="DetailPage.openUpgrade()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>升单为 39800 系统课</button>';
    if (Auth.can('ledgerEdit')) actions += '<button class="btn btn-outline" onclick="DetailPage.openAdjust()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>手动调整金额/课时</button>';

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
              consChipHtml(s) +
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
              (Auth.can('viewAuthor') && s.createdByName ? '<span><span class="label">录入人：</span><span class="value">' + escapeHtml(s.createdByName) + '</span></span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="detail-actions">' + actions + '</div>' +
        (overviewHtml ? '<div class="detail-overview">' + overviewHtml + '</div>' : '') +
        sections +
        imageSectionHtml() +
      '</div>';
    // 加载并绑定留痕图片（与模块渲染解耦，独立异步）
    loadImages(id);
    bindUpload();
  }

  // 留痕图片区块（独立于学员档案模块，单独异步加载云存储图片）
  function imageSectionHtml() {
    const canUpload = Auth.can('uploadImage');
    return '<div class="detail-images" id="detail-images">' +
      '<div class="section-title">过程留痕图片</div>' +
      '<div class="img-grid" id="img-grid"><div class="img-loading">加载中…</div></div>' +
      (canUpload ? '<div class="img-upload-row"><button class="btn btn-outline btn-sm" type="button" id="img-add-btn">＋ 添加图片</button><input type="file" id="img-file" accept="image/*" style="display:none"></div>' : '') +
      '</div>';
  }

  let imageCache = [];

  async function loadImages(id) {
    const grid = document.getElementById('img-grid');
    if (!grid) return;
    let res;
    try { res = await Cloud.call('image_list', { studentId: String(id) }); }
    catch (e) { grid.innerHTML = '<div class="img-empty">图片加载失败（网络错误）</div>'; return; }
    if (!res || !res.ok) { grid.innerHTML = '<div class="img-empty">图片加载失败</div>'; return; }
    imageCache = res.list || [];
    if (!imageCache.length) {
      grid.innerHTML = '<div class="img-empty">暂无留痕图片' + (Auth.can('uploadImage') ? '，点击上方「添加图片」上传' : '') + '</div>';
      return;
    }
    grid.innerHTML = imageCache.map((it, i) =>
      '<div class="img-thumb" data-i="' + i + '" onclick="DetailPage.preview(' + i + ')">' +
        '<img src="' + escapeAttr(it.url) + '" loading="lazy" alt="">' +
        (Auth.can('uploadImage') ? '<button class="img-del" type="button" title="删除" onclick="event.stopPropagation();DetailPage.deleteImage(\'' + it.id + '\')">×</button>' : '') +
        (it.note ? '<div class="img-note">' + escapeHtml(it.note) + '</div>' : '') +
      '</div>'
    ).join('');
  }

  function bindUpload() {
    const addBtn = document.getElementById('img-add-btn');
    const fileInput = document.getElementById('img-file');
    if (!addBtn || !fileInput) return;
    addBtn.onclick = () => fileInput.click();
    fileInput.onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImage(file, (dataUrl) => {
        addBtn.disabled = true; addBtn.textContent = '上传中…';
        Cloud.call('image_upload', { studentId: String(currentId), base64: dataUrl, note: '' })
          .then((res) => {
            addBtn.disabled = false; addBtn.textContent = '＋ 添加图片';
            fileInput.value = '';
            if (!res || !res.ok) { Toast.show((res && res.error) || '上传失败', 'error'); return; }
            Toast.show('图片已上传', 'success');
            loadImages(currentId);
          })
          .catch(() => { addBtn.disabled = false; addBtn.textContent = '＋ 添加图片'; Toast.show('上传失败（网络错误）', 'error'); });
      });
    };
  }

  // 前端压缩：最长边 1280px、JPEG 0.8，规避云函数 3 秒超时
  function compressImage(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        let { width, height } = img;
        if (width > max || height > max) {
          if (width >= height) { height = Math.round(height * max / width); width = max; }
          else { width = Math.round(width * max / height); height = max; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        try { cb(canvas.toDataURL('image/jpeg', 0.8)); }
        catch (e) { cb(reader.result); }
      };
      img.onerror = () => cb(reader.result);
      img.src = reader.result;
    };
    reader.onerror = () => Toast.show('读取图片失败', 'error');
    reader.readAsDataURL(file);
  }

  function preview(i) {
    const it = imageCache[i];
    if (!it) return;
    let lb = document.getElementById('img-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'img-lightbox';
      lb.className = 'img-lightbox hidden';
      lb.onclick = () => lb.classList.add('hidden');
      document.body.appendChild(lb);
    }
    lb.innerHTML = '<div class="img-lightbox-inner"><img src="' + escapeAttr(it.url) + '"><div class="img-lightbox-cap">' + escapeHtml(it.note || '') + '</div></div>';
    lb.classList.remove('hidden');
  }

  async function deleteImage(id) {
    if (!confirm('确定删除这张图片吗？此操作不可恢复。')) return;
    let res;
    try { res = await Cloud.call('image_delete', { id: String(id) }); }
    catch (e) { Toast.show('删除失败（网络错误）', 'error'); return; }
    if (!res || !res.ok) { Toast.show((res && res.error) || '删除失败', 'error'); return; }
    Toast.show('已删除图片', 'success');
    loadImages(currentId);
  }

  function infoItem(label, value) {
    return '<div class="info-item"><div class="label">' + label + '</div><div class="value">' + (value == null || value === '' ? '-' : escapeHtml(String(value))) + '</div></div>';
  }

  // 详情头部「消费总金额」胶囊：只读，来自课程流水聚合；点击进入流水页查看
  function consChipHtml(s) {
    const t = DB.ledgerTotal(s.id);
    const count = DB.getLedger(s.id).length;
    return '<div class="cons-chip" role="button" tabindex="0" title="点击查看课程流水" onclick="Router.go(\'ledger\')">' +
      '<span class="cons-chip-label">消费总金额</span>' +
      '<span class="cons-chip-amount">¥' + Number(t.amount).toLocaleString() + '</span>' +
      '<span class="cons-chip-hint">' + (count ? ('查看 ' + count + ' 笔流水 ›') : '暂无流水 ›') + '</span>' +
    '</div>';
  }

  // 详情头部「剩余课时」胶囊：只读，由课程流水自动同步（含初始化课时 + 购买/调整差额）
  function sessChipHtml(s) {
    const t = DB.ledgerTotal(s.id);
    return '<div class="sess-chip" title="由课程流水自动同步（只读）">' +
      '<span class="sess-chip-label">剩余课时</span>' +
      '<span class="sess-chip-amount">' + t.sessions + '</span>' +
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

  async function deleteStudent() {
    const s = DB.getById(currentId);
    if (!s) return;
    if (!confirm('确定删除学员「' + s.name + '」吗？此操作不可恢复。')) return;
    // 先调后端删除（权限校验在云端）
    const res = await Cloud.call('student_delete', { ids: [String(currentId)] });
    if (!res || !res.ok) {
      Toast.show((res && res.error) || '删除失败：网络错误或无权限', 'error');
      return;
    }
    DB.removeManyLocal([currentId]);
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

  // ---------- 手动调整（仅管理员 ledgerEdit）----------
  // 在详情页直接调整消费总金额 / 剩余课时，差额写入课程流水（type='adjust'），流水页可见
  function openAdjust() {
    const s = DB.getById(currentId);
    if (!s) return;
    if (!Auth.can('ledgerEdit')) { Toast.show('无调整权限', 'error'); return; }
    const t = DB.ledgerTotal(currentId);
    const nm = document.getElementById('adjust-name');
    if (nm) nm.textContent = s.name;
    const cur = document.getElementById('adjust-current');
    if (cur) cur.innerHTML = '当前消费总金额 <b>¥' + Number(t.amount).toLocaleString() + '</b> · 剩余课时 <b>' + t.sessions + '</b> 次';
    setVal('adjust-amount', '');
    setVal('adjust-sessions', '');
    setVal('adjust-note', '');
    Modal.open('adjust-modal');
  }

  function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v == null ? '' : v; }

  function saveAdjust() {
    const aEl = document.getElementById('adjust-amount');
    const sEl = document.getElementById('adjust-sessions');
    const nEl = document.getElementById('adjust-note');
    const amtDelta = parseFloat(aEl ? aEl.value : '');
    const sessDelta = parseFloat(sEl ? sEl.value : '');
    if ((isNaN(amtDelta) || amtDelta === 0) && (isNaN(sessDelta) || sessDelta === 0)) {
      Toast.show('请至少填写一项调整（可正可负）', 'error'); return;
    }
    const note = (nEl && nEl.value ? nEl.value.trim() : '') || '手动调整';
    DB.addLedger({
      studentId: currentId,
      type: 'adjust',
      content: '手动调整',
      amount: isNaN(amtDelta) ? 0 : amtDelta,
      sessions: isNaN(sessDelta) ? 0 : sessDelta,
      category: '调整',
      note: note,
    });
    Modal.close('adjust-modal');
    Toast.show('已同步调整至课程流水', 'success');
    render(currentId);
  }

  return { render, startEdit, cancelEdit, saveEdit, deleteStudent, openUpgrade, confirmUpgrade,
    openAdjust, saveAdjust, preview, deleteImage };
})();

Router.register('detail', (id) => DetailPage.render(id));
