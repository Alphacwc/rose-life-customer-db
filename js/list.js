/* ============================================================
 * list.js — 学员列表页（schema 派生字段）
 * 渲染统计、搜索、筛选、批量删除、导出、表格
 * 注册到 Router: Router.register('list', render)
 * 全局对象：ListPage
 * ============================================================ */
const ListPage = (function () {
  let state = {
    keyword: '',
    level: '',
    dealStatus: '',
    courseType: '',
    page: 1,
    pageSize: 8,
    selected: new Set(),
  };

  function filtered() {
    let list = DB.getAll();
    const kw = state.keyword.trim().toLowerCase();
    if (kw) {
      list = list.filter((s) =>
        (s.name || '').toLowerCase().includes(kw) ||
        (s.wxid || '').toLowerCase().includes(kw) ||
        (s.fields && ((s.fields.m1_wxid || '') + (s.fields.m2_city || '') + (s.fields.m1_referrer || '')).toLowerCase().includes(kw))
      );
    }
    if (state.level) list = list.filter((s) => s.level === state.level);
    if (state.dealStatus) list = list.filter((s) => s.dealStatus === state.dealStatus);
    if (state.courseType) list = list.filter((s) => s.courseType === state.courseType);
    return list;
  }

  function renderStats() {
    const s = DB.stats();
    const cards = [
      { stat: 'all', value: '', label: '全部学员', count: s.total },
      { stat: 'level', value: 'A', label: 'A 类客户', count: s.a },
      { stat: 'level', value: 'B', label: 'B 类客户', count: s.b },
      { stat: 'level', value: 'C', label: 'C 类客户', count: s.c },
      { stat: 'dealStatus', value: '已成交', label: '已成交', count: s.closed },
      { stat: 'dealStatus', value: '跟进中', label: '跟进中', count: s.following },
      { stat: 'courseType', value: '5980', label: '5980 课程', count: s.c5980 },
      { stat: 'courseType', value: '39800', label: '39800 系统课', count: s.c39800 },
    ];
    return cards.map((c) => {
      const active = isStatActive(c.stat, c.value) ? ' active' : '';
      return '<div class="stat-card clickable' + active + '" data-stat="' + c.stat + '" data-value="' + c.value + '" onclick="ListPage.applyStatFilter(\'' + c.stat + '\',\'' + c.value + '\')">' +
        '<div class="stat-value">' + c.count + '</div><div class="stat-label">' + c.label + '</div></div>';
    }).join('');
  }

  // 统计卡点击态：单维度互斥（除 all 外，同一维度点击切换，跨维度自动互斥）
  function isStatActive(stat, value) {
    if (stat === 'all') return !state.level && !state.dealStatus && !state.courseType;
    if (stat === 'level') return state.level === value;
    if (stat === 'dealStatus') return state.dealStatus === value;
    if (stat === 'courseType') return state.courseType === value;
    return false;
  }

  function renderStatsRow() {
    const sr = document.querySelector('.stats-row');
    if (sr) sr.innerHTML = renderStats();
  }

  // 点击统计卡 → 筛选对应学员；再点同一分类则取消
  function applyStatFilter(stat, value) {
    if (stat === 'all') {
      state.level = ''; state.dealStatus = ''; state.courseType = '';
    } else {
      const cur = stat === 'level' ? state.level : stat === 'dealStatus' ? state.dealStatus : state.courseType;
      const wasActive = cur === value;
      state.level = ''; state.dealStatus = ''; state.courseType = '';
      if (!wasActive) {
        if (stat === 'level') state.level = value;
        else if (stat === 'dealStatus') state.dealStatus = value;
        else if (stat === 'courseType') state.courseType = value;
      }
    }
    state.page = 1;
    syncFiltersUI();
    renderStatsRow();
    renderTable();
  }

  // 让等级 / 状态下拉与统计卡筛选状态保持一致
  function syncFiltersUI() {
    const fl = document.getElementById('filter-level');
    const fs = document.getElementById('filter-status');
    if (fl) fl.value = state.level;
    if (fs) fs.value = state.dealStatus;
  }

  function toolbar() {
    const canEntry = Auth.can('entry');
    const canDelete = Auth.can('delete');
    const canExport = Auth.can('export');
    const importBtn = canEntry
      ? '<button class="btn btn-primary btn-sm" onclick="Router.go(\'entry-import\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>导入 Excel</button>'
      : '';
    const addBtn = canEntry
      ? '<button class="btn btn-outline btn-sm" onclick="Modal.open(\'add-modal\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>新增学员</button>'
      : '';
    const delBtn = canDelete
      ? '<button class="btn btn-danger btn-sm" id="batch-delete-btn" onclick="ListPage.batchDelete()" disabled><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>批量删除</button>'
      : '';
    const exportBtn = canExport
      ? '<button class="btn btn-ghost btn-sm" onclick="ExportUtil.exportCurrent()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>导出</button>'
      : '';
    const checkCol = canDelete ? '<th class="col-check"><input type="checkbox" id="check-all" onchange="ListPage.toggleAll(this)"></th>' : '';
    return { importBtn, addBtn, delBtn, exportBtn, checkCol };
  }

  function render() {
    const root = document.getElementById('content-list');
    if (!root) return;
    const tb = toolbar();
    root.innerHTML = '' +
      '<div class="page-header">' +
        '<h1>学员列表</h1>' +
        '<div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div>' +
      '</div>' +
      '<div class="page-body">' +
        '<div class="stats-row">' + renderStats() + '</div>' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<div class="search-box">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>' +
              '<input type="text" id="search-input" placeholder="搜索姓名、微信号..." value="' + state.keyword + '">' +
            '</div>' +
            '<select class="filter-select" id="filter-level"><option value="">全部等级</option><option value="A">A 类</option><option value="B">B 类</option><option value="C">C 类</option></select>' +
            '<select class="filter-select" id="filter-status"><option value="">全部状态</option><option value="已成交">已成交</option><option value="跟进中">跟进中</option></select>' +
          '</div>' +
          '<div class="toolbar-actions">' + tb.importBtn + tb.addBtn + tb.delBtn + tb.exportBtn + '</div>' +
        '</div>' +
        '<div class="data-table-wrapper"><table class="data-table" id="student-table">' +
          '<thead><tr>' + tb.checkCol +
            '<th>序号</th><th>加微信时间</th><th>姓名</th><th>微信号</th>' +
            '<th>顾客等级</th><th>成交金额</th><th>上课时间</th><th>课程类型</th><th>老带新</th><th>三年业绩趋势</th>' +
          '</tr></thead><tbody id="table-body"></tbody></table></div>' +
        '<div class="pagination" id="pagination"></div>' +
      '</div>';

    const searchInput = document.getElementById('search-input');
    searchInput.addEventListener('input', (e) => { state.keyword = e.target.value; state.page = 1; renderTable(); });
    const fl = document.getElementById('filter-level');
    const fs = document.getElementById('filter-status');
    fl.value = state.level; fs.value = state.dealStatus;
    fl.addEventListener('change', (e) => { state.level = e.target.value; state.page = 1; renderStatsRow(); renderTable(); });
    fs.addEventListener('change', (e) => { state.dealStatus = e.target.value; state.page = 1; renderStatsRow(); renderTable(); });

    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById('table-body');
    if (!tbody) return;
    const list = filtered();
    const canDelete = Auth.can('delete');
    const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageItems = list.slice(start, start + state.pageSize);

    if (pageItems.length === 0) {
      const cols = canDelete ? 11 : 10;
      tbody.innerHTML = '<tr class="empty-row"><td colspan="' + cols + '">暂无匹配的学员数据</td></tr>';
    } else {
      tbody.innerHTML = pageItems.map((s, i) => {
        const check = canDelete ? '<td class="col-check"><input type="checkbox" class="row-check" data-id="' + s.id + '" onchange="ListPage.onCheck(this)" ' + (state.selected.has(s.id) ? 'checked' : '') + '></td>' : '';
        const levelTag = s.level === 'A' ? 'tag-primary' : s.level === 'B' ? 'tag-rose' : s.level === 'C' ? 'tag-outline' : 'tag-outline';
        const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';
        const seq = (s.fields && s.fields.m1_seq) ? s.fields.m1_seq : (start + i + 1);
        return '<tr>' + check +
          '<td>' + seq + '</td>' +
          '<td>' + (s.wechatDate || '-') + '</td>' +
          '<td class="cell-name" onclick="Router.go(\'detail\', ' + s.id + ')">' + (s.name || '-') + '</td>' +
          '<td class="cell-wxid">' + (s.wxid || '-') + '</td>' +
          '<td>' + (s.level ? '<span class="tag ' + levelTag + '">' + s.level + '类</span>' : '-') + '</td>' +
          '<td class="cell-amount">¥' + Number(s.amount || 0).toLocaleString() + '</td>' +
          '<td>' + (s.classDate || '-') + '</td>' +
          '<td><span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span></td>' +
          '<td>' + (s.referrer || '-') + '</td>' +
          '<td class="cell-trend">' + renderTrend(s) + '</td>' +
        '</tr>';
      }).join('');
    }
    renderPagination(totalPages);
    updateBatchBtn();
  }

  function renderPagination(totalPages) {
    const pg = document.getElementById('pagination');
    if (!pg) return;
    let html = '<button ' + (state.page <= 1 ? 'disabled' : '') + ' onclick="ListPage.gotoPage(' + (state.page - 1) + ')">上一页</button>';
    for (let p = 1; p <= totalPages; p++) {
      html += '<button class="' + (p === state.page ? 'active' : '') + '" onclick="ListPage.gotoPage(' + p + ')">' + p + '</button>';
    }
    html += '<button ' + (state.page >= totalPages ? 'disabled' : '') + ' onclick="ListPage.gotoPage(' + (state.page + 1) + ')">下一页</button>';
    pg.innerHTML = html;
  }

  function gotoPage(p) { state.page = p; renderTable(); }

  function onCheck(box) {
    const id = Number(box.dataset.id);
    if (box.checked) state.selected.add(id); else state.selected.delete(id);
    updateBatchBtn();
  }

  function toggleAll(box) {
    document.querySelectorAll('.row-check').forEach((c) => {
      c.checked = box.checked;
      const id = Number(c.dataset.id);
      if (box.checked) state.selected.add(id); else state.selected.delete(id);
    });
    updateBatchBtn();
  }

  function updateBatchBtn() {
    const btn = document.getElementById('batch-delete-btn');
    if (btn) btn.disabled = state.selected.size === 0;
  }

  function batchDelete() {
    const ids = Array.from(state.selected);
    if (ids.length === 0) return;
    if (!confirm('确定删除选中的 ' + ids.length + ' 名学员吗？此操作不可恢复。')) return;
    const n = DB.removeMany(ids);
    state.selected.clear();
    Toast.show('已删除 ' + n + ' 名学员', 'success');
    render();
  }

  function resetState() {
    state = { keyword: '', level: '', dealStatus: '', courseType: '', page: 1, pageSize: 8, selected: new Set() };
  }

  // 列表行内「三年业绩」迷你趋势条（平行数据在列表层即见对比；5980 学员无该字段显示占位）
  function renderTrend(s) {
    const ov = DB.getOverview(s);
    const perf = ov.series && ov.series[0];
    if (!perf || !perf.items.some((it) => it.value !== '' && it.value != null)) return '<span class="muted">—</span>';
    const max = perf.max || 1;
    const bars = perf.items.map((it) => {
      const num = parseFloat(it.value);
      const pct = (!isNaN(num) && num > 0) ? Math.max(10, Math.round((num / max) * 100)) : 2;
      const lab = it.label.replace(/年(业绩|利润)?/, '');
      return '<span class="lst-bar" style="height:' + pct + '%" title="' + it.label + '：' + (it.value || '') + '">' + (lab.length <= 2 ? '<i>' + lab + '</i>' : '') + '</span>';
    }).join('');
    return '<div class="lst-trend" aria-label="三年业绩趋势">' + bars + '</div>';
  }

  return { render, renderTable, gotoPage, onCheck, toggleAll, batchDelete, resetState, applyStatFilter, getFiltered: () => filtered() };
})();

Router.register('list', () => ListPage.render());
