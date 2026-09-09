/* ============================================================
 * leads.js — 客资表页面（独立模块，与学生表互不引用）
 * 字段：微信号 / 姓名 / 手机号 / 助教（4 个核心字段）
 * 状态：跟进中 / 已成交（两档）
 * 录入方式：手动新增按钮 + 表单（不走 Excel 导入）
 * 查重：OR — 微信号 OR 手机号 任一命中即提示重复
 * 权限：viewer 只看；sales/admin 可新增/编辑/切状态；仅 admin 可删除
 * 注册到 Router: Router.register('leads', render)
 * 全局对象：LeadsPage
 * ============================================================ */
const LeadsPage = (function () {
  let state = {
    keyword: '',
    status: '',
    tutor: '',
    page: 1,
    pageSize: 10,
    editingId: null
  };

  // ========== 工具 ==========
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ========== 数据 ==========
  // 学员（sellers）+ 客资 助教字段去重 → datalist 用
  function buildTutorOptions() {
    const list = (typeof DB !== 'undefined' && DB.getTutorList) ? DB.getTutorList() : [];
    return '<option value=""></option>' + list.map((t) => '<option value="' + escapeHtml(t) + '"></option>').join('');
  }

  function getFiltered() {
    if (typeof DB === 'undefined' || !DB.filterLeads) return [];
    return DB.filterLeads({ keyword: state.keyword, status: state.status, tutor: state.tutor });
  }

  function stats() {
    const list = (typeof DB !== 'undefined' && DB.getAllLeads) ? DB.getAllLeads() : [];
    const following = list.filter((l) => l.status === '跟进中').length;
    const closed = list.filter((l) => l.status === '已成交').length;
    return { total: list.length, following, closed };
  }

  // ========== 渲染 ==========
  function renderStats() {
    const s = stats();
    const items = [
      { key: '', label: '全部客资', count: s.total },
      { key: '跟进中', label: '跟进中', count: s.following },
      { key: '已成交', label: '已成交', count: s.closed }
    ];
    return items.map((c) => {
      const active = state.status === c.key ? ' active' : '';
      return '<div class="stat-card clickable' + active + '" onclick="LeadsPage.applyStatFilter(\'' + c.key + '\')">' +
        '<div class="stat-value">' + c.count + '</div><div class="stat-label">' + c.label + '</div></div>';
    }).join('');
  }

  function renderStatsRow() {
    const sr = document.querySelector('#content-leads .stats-row');
    if (sr) sr.innerHTML = renderStats();
  }

  function applyStatFilter(status) {
    state.status = state.status === status ? '' : status;
    state.page = 1;
    renderStatsRow();
    renderTable();
  }

  function renderToolbar() {
    const canEdit = Auth.can('edit');      // sales / admin 可录入编辑（共用 entry/edit 位）
    const canDelete = Auth.can('delete');  // 仅 admin
    const addBtn = canEdit
      ? '<button class="btn btn-primary btn-sm" onclick="LeadsPage.openLeadModal(null)">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>' +
        '新增客资</button>'
      : '';
    const tutorOptions = buildTutorOptions();
    return { addBtn, tutorOptions };
  }

  function render() {
    const root = document.getElementById('content-leads');
    if (!root) return;
    const tb = renderToolbar();
    root.innerHTML = '' +
      '<div class="page-header">' +
        '<h1>客资表</h1>' +
        '<div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div>' +
      '</div>' +
      '<div class="page-body">' +
        '<div class="stats-row">' + renderStats() + '</div>' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<div class="search-box">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>' +
              '<input type="text" id="lead-search-input" placeholder="搜索微信号/姓名/手机号/助教..." value="' + escapeHtml(state.keyword) + '">' +
            '</div>' +
            '<select class="filter-select" id="lead-filter-status">' +
              '<option value="">全部状态</option>' +
              '<option value="跟进中"' + (state.status === '跟进中' ? ' selected' : '') + '>跟进中</option>' +
              '<option value="已成交"' + (state.status === '已成交' ? ' selected' : '') + '>已成交</option>' +
            '</select>' +
            '<select class="filter-select" id="lead-filter-tutor">' +
              '<option value="">全部助教</option>' +
              DB.getTutorList().map((t) => '<option value="' + escapeHtml(t) + '"' + (state.tutor === t ? ' selected' : '') + '>' + escapeHtml(t) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="toolbar-actions">' + tb.addBtn + '</div>' +
        '</div>' +
        '<div class="data-table-wrapper"><table class="data-table" id="leads-table">' +
          '<thead><tr>' +
            '<th>序号</th><th>微信号</th><th>姓名</th><th>手机号</th><th>助教负责人</th><th>状态</th><th class="col-op">操作</th>' +
          '</tr></thead><tbody id="leads-table-body"></tbody></table></div>' +
        '<div class="pagination" id="leads-pagination"></div>' +
        '<datalist id="lead-tutor-options">' + tb.tutorOptions + '</datalist>' +
      '</div>';

    const searchInput = document.getElementById('lead-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.keyword = e.target.value;
        state.page = 1;
        renderTable();
      });
    }
    const fs = document.getElementById('lead-filter-status');
    if (fs) fs.addEventListener('change', (e) => {
      state.status = e.target.value;
      state.page = 1;
      renderStatsRow();
      renderTable();
    });
    const ft = document.getElementById('lead-filter-tutor');
    if (ft) ft.addEventListener('change', (e) => {
      state.tutor = e.target.value;
      state.page = 1;
      renderTable();
    });

    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById('leads-table-body');
    if (!tbody) return;
    const list = getFiltered();
    const canEdit = Auth.can('edit');
    const canDelete = Auth.can('delete');
    const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageItems = list.slice(start, start + state.pageSize);

    if (pageItems.length === 0) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="7">暂无匹配的客资数据</td></tr>';
    } else {
      tbody.innerHTML = pageItems.map((l, i) => {
        const seq = start + i + 1;
        const statusTag = l.status === '已成交'
          ? '<span class="tag tag-primary">已成交</span>'
          : '<span class="tag tag-rose">跟进中</span>';
        // 行内可点切换状态（仅编辑权用户能切）
        const statusCell = canEdit
          ? '<td><a href="javascript:void(0)" onclick="LeadsPage.toggleStatus(\'' + escapeHtml(l.id) + '\',event)" title="点击切换状态">' + statusTag + '</a></td>'
          : '<td>' + statusTag + '</td>';
        const editBtn = canEdit
          ? '<a href="javascript:void(0)" onclick="LeadsPage.openLeadModal(\'' + escapeHtml(l.id) + '\')">编辑</a> · '
          : '';
        const delBtn = canDelete
          ? '<a href="javascript:void(0)" onclick="LeadsPage.deleteLead(\'' + escapeHtml(l.id) + '\')" style="color:#c0392b">删除</a>'
          : '';
        return '<tr>' +
          '<td>' + seq + '</td>' +
          '<td class="cell-wxid">' + escapeHtml(l.wechatId || '-') + '</td>' +
          '<td class="cell-name">' + escapeHtml(l.name || '-') + '</td>' +
          '<td>' + escapeHtml(l.phone || '-') + '</td>' +
          '<td>' + escapeHtml(l.tutor || '—') + '</td>' +
          statusCell +
          '<td class="col-op">' + editBtn + delBtn + '</td>' +
        '</tr>';
      }).join('');
    }
    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    const pg = document.getElementById('leads-pagination');
    if (!pg) return;
    let html = '<button ' + (state.page <= 1 ? 'disabled' : '') + ' onclick="LeadsPage.gotoPage(' + (state.page - 1) + ')">上一页</button>';
    for (let p = 1; p <= totalPages; p++) {
      html += '<button class="' + (p === state.page ? 'active' : '') + '" onclick="LeadsPage.gotoPage(' + p + ')">' + p + '</button>';
    }
    html += '<button ' + (state.page >= totalPages ? 'disabled' : '') + ' onclick="LeadsPage.gotoPage(' + (state.page + 1) + ')">下一页</button>';
    pg.innerHTML = html;
  }

  function gotoPage(p) { state.page = p; renderTable(); }

  // ========== 新增 / 编辑 弹窗 ==========
  function openLeadModal(id) {
    if (!Auth.can('edit')) {
      Toast.show('当前角色无录入/编辑权限', 'error');
      return;
    }
    state.editingId = id != null ? id : null;
    const title = document.getElementById('lead-modal-title');
    if (title) title.textContent = id != null ? '编辑客资' : '新增客资';
    // 刷新 datalist（每次打开都重建，避免新助教没进列表）
    const dl = document.getElementById('lead-tutor-options');
    if (dl) dl.innerHTML = buildTutorOptions();

    let lead = null;
    if (id != null) {
      lead = DB.getLeadById(id);
      if (!lead) { Toast.show('客资不存在', 'error'); return; }
    }
    document.getElementById('lead-wxid').value  = lead ? (lead.wechatId || '') : '';
    document.getElementById('lead-name').value  = lead ? (lead.name || '')      : '';
    document.getElementById('lead-phone').value = lead ? (lead.phone || '')     : '';
    document.getElementById('lead-tutor').value = lead ? (lead.tutor || '')     : '';
    Modal.open('lead-modal');
    setTimeout(() => {
      const el = document.getElementById('lead-wxid');
      if (el) el.focus();
    }, 50);
  }

  function closeLeadModal() {
    state.editingId = null;
    Modal.close('lead-modal');
  }

  async function saveLead() {
    if (!Auth.can('edit')) { Toast.show('当前角色无录入/编辑权限', 'error'); return; }
    const wechatId = (document.getElementById('lead-wxid').value || '').trim();
    const name     = (document.getElementById('lead-name').value  || '').trim();
    const phone    = (document.getElementById('lead-phone').value || '').trim();
    const tutor    = (document.getElementById('lead-tutor').value || '').trim();
    if (!wechatId && !phone) {
      Toast.show('微信号与手机号至少填一项', 'error');
      return;
    }
    const btn = document.getElementById('lead-save-btn');
    if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }

    const isEdit = state.editingId != null;

    // 1) 客户端预查重（同步、快速，给用户即时反馈）
    const dupLocal = DB.duplicateLeadLocal({ id: isEdit ? state.editingId : null, wechatId, phone });
    if (dupLocal) {
      if (btn) { btn.disabled = false; btn.textContent = '保存'; }
      showDuplicateCard(dupLocal);
      Toast.show('客资库已有该客资', 'error');
      return;
    }

    // 2) 调云端（云端同样 OR 查重，作为权威）
    let res;
    try {
      if (isEdit) {
        res = await Cloud.call('lead_update', { id: String(state.editingId), record: { wechatId, name, phone, tutor } });
      } else {
        res = await Cloud.call('lead_add', { record: { wechatId, name, phone, tutor } });
      }
    } catch (e) {
      res = { ok: false, error: '网络错误' };
    }
    if (btn) { btn.disabled = false; btn.textContent = '保存'; }
    if (res && res.ok) {
      Toast.show(isEdit ? '已更新客资' : '已新增客资', 'success');
      closeLeadModal();
      // 重新拉全量，确保排序、缓存与云端一致
      try {
        const r = await Cloud.call('lead_list', {});
        if (r && r.ok && Array.isArray(r.list) && typeof DB !== 'undefined' && DB.filterLeads) {
          // 直接更新 leadCache：data.js 没暴露 setter，这里用 init 的方式副作用较大
          // 改为手动替换：清空 + 灌入
          // 借助私有接口：DB.leadReplaceAll = (list) => { leadCache = list; }
          if (DB.replaceLeads) DB.replaceLeads(r.list);
        }
      } catch (e) {}
      render();
      return;
    }
    // 错误处理：查重命中 / 字段不合规 / 权限
    if (res && res.duplicate && res.hit) {
      showDuplicateCard(res.hit);
      Toast.show('客资库已有该客资', 'error');
    } else {
      Toast.show((res && res.error) || '保存失败', 'error');
    }
  }

  function showDuplicateCard(hit) {
    const card = document.getElementById('lead-dup-card');
    if (!card) { Modal.open('lead-dup-modal'); return; }
    const h = hit || {};
    card.innerHTML =
      '<div class="dup-card-inner">' +
        '<div class="dup-row"><span class="dup-label">微信号</span><span class="dup-value">' + escapeHtml(h.wechatId || h.wechat_id || '-') + '</span></div>' +
        '<div class="dup-row"><span class="dup-label">姓名</span><span class="dup-value">' + escapeHtml(h.name || '-') + '</span></div>' +
        '<div class="dup-row"><span class="dup-label">手机号</span><span class="dup-value">' + escapeHtml(h.phone || '-') + '</span></div>' +
        '<div class="dup-row"><span class="dup-label">助教</span><span class="dup-value">' + escapeHtml(h.tutor || '-') + '</span></div>' +
        '<div class="dup-row"><span class="dup-label">状态</span><span class="dup-value">' + escapeHtml(h.status || '-') + '</span></div>' +
      '</div>';
    Modal.open('lead-dup-modal');
  }

  // ========== 状态切换 / 删除 ==========
  async function toggleStatus(id, ev) {
    if (ev) ev.stopPropagation();
    if (!Auth.can('edit')) { Toast.show('当前角色无权限', 'error'); return; }
    const lead = DB.getLeadById(id);
    if (!lead) { Toast.show('客资不存在', 'error'); return; }
    const next = lead.status === '跟进中' ? '已成交' : '跟进中';
    let res;
    try { res = await Cloud.call('lead_updateStatus', { id: String(id), status: next }); }
    catch (e) { res = { ok: false, error: '网络错误' }; }
    if (res && res.ok) {
      lead.status = next;     // 本地即时
      lead.updatedAt = new Date().toISOString().slice(0, 10);
      Toast.show('已切换为「' + next + '」', 'success');
      render();
      renderStatsRow();
    } else {
      Toast.show((res && res.error) || '切换失败', 'error');
    }
  }

  async function deleteLead(id) {
    if (!Auth.can('delete')) { Toast.show('仅管理员可删除', 'error'); return; }
    const lead = DB.getLeadById(id);
    if (!lead) { Toast.show('客资不存在', 'error'); return; }
    const ok = confirm('确定删除该客资吗？\n微信号：' + (lead.wechatId || '-') + '\n姓名：' + (lead.name || '-') + '\n此操作不可恢复。');
    if (!ok) return;
    let res;
    try { res = await Cloud.call('lead_delete', { ids: [String(id)] }); }
    catch (e) { res = { ok: false, error: '网络错误' }; }
    if (res && res.ok) {
      DB.removeLead(id);
      Toast.show('已删除客资', 'success');
      render();
      renderStatsRow();
    } else {
      Toast.show((res && res.error) || '删除失败', 'error');
    }
  }

  function resetState() {
    state = { keyword: '', status: '', tutor: '', page: 1, pageSize: 10, editingId: null };
  }

  // 暴露给 router / 全局
  return {
    render, gotoPage, applyStatFilter,
    openLeadModal, closeLeadModal, saveLead,
    toggleStatus, deleteLead,
    resetState
  };
})();

Router.register('leads', () => LeadsPage.render());
