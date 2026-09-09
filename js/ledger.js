/* ============================================================
 * ledger.js — 课程流水页（独立页，侧边栏入口）
 * 主数据源：学员详情「消费总金额 / 剩余课时」均由此聚合
 * 权限：查看/导出 对所有角色开放；新增/编辑/删除 仅管理员（ledgerEdit）
 * 全局对象：LedgerPage
 * ============================================================ */
const LedgerPage = (function () {
  let filterCat = 'all';       // all | 项目 | 套品
  let filterStudent = 'all';   // all | studentId
  let filterKeyword = '';      // 检索关键字（单号/学员/内容/支付方式/备注）
  let editingId = null;

  function canEdit() { return Auth.can('ledgerEdit'); }

  function render() {
    const root = document.getElementById('content-ledger');
    if (!root) return;
    const canAdd = Auth.can('ledgerEdit');
    const canExport = Auth.can('export');
    const students = DB.getAll();

    // 一级子 Tab：仅「购买记录」可用，其余占位（即将上线）
    const subTabs = [
      { key: 'purchase', label: '购买记录', active: true },
      { key: 'gift', label: '赠送记录' },
      { key: 'consume', label: '消耗记录' },
      { key: 'refund', label: '退换记录' },
      { key: 'member', label: '会员卡记录' },
      { key: 'debt', label: '欠还款记录' },
      { key: 'point', label: '积分记录' },
      { key: 'coupon', label: '优惠券记录' },
      { key: 'lost', label: '失品记录' },
    ];
    const subTabsHtml = subTabs.map((t) =>
      '<div class="ledger-subtab ' + (t.active ? 'active' : 'disabled') + '"' + (t.active ? '' : ' title="即将上线"') + '>' + t.label + '</div>'
    ).join('');

    const cats = [
      { key: 'all', label: '全部' },
      { key: '项目', label: '项目' },
      { key: '套品', label: '套品' },
    ];
    const catsHtml = cats.map((c) =>
      '<div class="filter-chip ' + (filterCat === c.key ? 'active' : '') + '" onclick="LedgerPage.setCat(\'' + c.key + '\')">' + c.label + '</div>'
    ).join('');

    const stuOptions = '<option value="all">全部学员</option>' +
      students.map((s) => '<option value="' + s.id + '"' + (Number(filterStudent) === Number(s.id) ? ' selected' : '') + '>' + escapeHtml(s.name) + '</option>').join('');

    const actionsHtml =
      (canAdd ? '<button class="btn btn-primary btn-sm" onclick="LedgerPage.openPurchase()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>新增购买记录</button>' : '') +
      (canExport ? '<button class="btn btn-ghost btn-sm" onclick="LedgerPage.exportLedger()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>导出明细</button>' : '');

    root.innerHTML =
      '<div class="page-header"><div style="display:flex;align-items:center;gap:12px;"><h1>课程流水</h1></div>' +
        '<div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="ledger-toolbar">' +
          '<div class="ledger-subtabs">' + subTabsHtml + '</div>' +
          '<div class="ledger-toolbar-actions">' + actionsHtml + '</div>' +
        '</div>' +
        '<div class="ledger-filterbar">' +
          '<div class="filter-chips">' + catsHtml + '</div>' +
          '<div class="ledger-student-filter"><select class="form-input ledger-student-select" onchange="LedgerPage.setStudent(this.value)">' + stuOptions + '</select></div>' +
          '<div class="ledger-search">' +
            '<svg class="ledger-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>' +
            '<input class="ledger-search-input" type="text" value="' + escapeHtml(filterKeyword) + '" placeholder="搜索 单号 / 学员 / 内容 / 支付方式 / 备注" oninput="LedgerPage.setKeyword(this.value)">' +
            (filterKeyword ? '<button class="ledger-search-clear" type="button" title="清除检索" onclick="LedgerPage.clearKeyword()">&times;</button>' : '') +
          '</div>' +
        '</div>' +
        '<div class="ledger-table-wrap" id="ledger-table-wrap">' + tableHtml() + '</div>' +
      '</div>';
  }

  function currentRows() {
    let rows = DB.getAllLedger();
    if (filterStudent !== 'all') rows = rows.filter((r) => Number(r.studentId) === Number(filterStudent));
    if (filterCat !== 'all') rows = rows.filter((r) => r.category === filterCat);
    if (filterKeyword) {
      const kw = filterKeyword.toLowerCase();
      rows = rows.filter((r) => {
        const name = (DB.studentName(r.studentId) || '').toLowerCase();
        const hay = [r.id, name, r.content, r.payMethod, r.activityCode, r.note]
          .map((x) => (x == null ? '' : String(x)).toLowerCase()).join(' ');
        return hay.indexOf(kw) >= 0;
      });
    }
    rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return rows;
  }

  function typeBadge(type) {
    if (type === 'purchase') return '<span class="ledger-badge badge-buy">购买</span>';
    if (type === 'adjust') return '<span class="ledger-badge badge-adj">调整</span>';
    if (type === 'init') return '<span class="ledger-badge badge-init">初始</span>';
    return '<span class="ledger-badge">未知</span>';
  }

  function tableHtml() {
    const rows = currentRows();
    if (!rows.length) {
      const kwHint = filterKeyword ? '，或未匹配检索词「' + escapeHtml(filterKeyword) + '」' : '';
      return '<div class="ledger-empty">暂无流水记录' + kwHint + (canEdit() ? '，点击右上角「新增购买记录」开始录入。' : '。') + '</div>';
    }
    const head = '<div class="ledger-row ledger-head">' +
      '<div class="lc-type">类型</div><div class="lc-no">单号</div><div class="lc-stu">学员</div><div class="lc-date">消费时间</div>' +
      '<div class="lc-content">消费内容</div><div class="lc-proj">项目</div><div class="lc-amount">消费金额</div><div class="lc-pay">支付方式</div>' +
      '<div class="lc-act">活动码</div><div class="lc-note">备注</div><div class="lc-op">操作</div></div>';
    const body = rows.map((r) => {
      const op = (canEdit() && r.type !== 'init')
        ? '<div class="ledger-item-actions">' +
            '<button class="btn btn-ghost btn-xs" type="button" onclick="LedgerPage.editPurchase(\'' + r.id + '\')">编辑</button>' +
            '<button class="btn btn-danger-ghost btn-xs" type="button" onclick="LedgerPage.deletePurchase(\'' + r.id + '\')">删除</button>' +
          '</div>'
        : (r.type === 'init' ? '<span class="muted">系统</span>' : '');
      const amt = r.amount ? ('¥' + Number(r.amount).toLocaleString()) : '—';
      return '<div class="ledger-row">' +
        '<div class="lc-type">' + typeBadge(r.type) + '</div>' +
        '<div class="lc-no">' + escapeHtml(r.id) + '</div>' +
        '<div class="lc-stu">' + escapeHtml(DB.studentName(r.studentId)) + '</div>' +
        '<div class="lc-date">' + escapeHtml(r.date || '-') + '</div>' +
        '<div class="lc-content">' + escapeHtml(r.content || '-') + (r.sessions ? ' <span class="lc-sess">· ' + r.sessions + ' 次</span>' : '') + '</div>' +
        '<div class="lc-proj">' + escapeHtml(r.project || '-') + '</div>' +
        '<div class="lc-amount ' + (r.amount < 0 ? 'neg' : '') + '">' + amt + '</div>' +
        '<div class="lc-pay">' + escapeHtml(r.payMethod || '-') + '</div>' +
        '<div class="lc-act">' + escapeHtml(r.activityCode || '-') + '</div>' +
        '<div class="lc-note">' + escapeHtml(r.note || '-') + '</div>' +
        '<div class="lc-op">' + op + (Auth.can('viewAuthor') && r.operatorName ? '<div class="lc-author muted">录入人：' + escapeHtml(r.operatorName) + '</div>' : '') + '</div>' +
      '</div>';
    }).join('');
    return head + body;
  }

  function refreshTable() {
    const wrap = document.getElementById('ledger-table-wrap');
    if (wrap) wrap.innerHTML = tableHtml();
  }

  function setCat(key) { filterCat = key; render(); }
  function setStudent(val) { filterStudent = val; refreshTable(); }
  function setKeyword(kw) { filterKeyword = (kw || '').trim(); refreshTable(); }
  function clearKeyword() { filterKeyword = ''; render(); }

  function openPurchase() {
    if (!canEdit()) { Toast.show('无录入权限', 'error'); return; }
    editingId = null;
    fillPurchaseForm(null);
    const saveBtn = document.getElementById('purchase-save');
    const cancelBtn = document.getElementById('purchase-cancel');
    if (saveBtn) { saveBtn.textContent = '添加记录'; }
    if (cancelBtn) { cancelBtn.style.display = 'none'; }
    Modal.open('purchase-modal');
  }

  function editPurchase(id) {
    if (!canEdit()) { Toast.show('无编辑权限', 'error'); return; }
    const rec = DB.getAllLedger().find((r) => String(r.id) === String(id));
    if (!rec) return;
    editingId = String(id);
    fillPurchaseForm(rec);
    const saveBtn = document.getElementById('purchase-save');
    const cancelBtn = document.getElementById('purchase-cancel');
    if (saveBtn) { saveBtn.textContent = '保存修改'; }
    if (cancelBtn) { cancelBtn.style.display = ''; }
    Modal.open('purchase-modal');
  }

  function fillPurchaseForm(rec) {
    const students = DB.getAll();
    const stuSel = document.getElementById('purchase-student');
    if (stuSel) {
      stuSel.innerHTML = students.map((s) => '<option value="' + s.id + '">' + escapeHtml(s.name) + '</option>').join('');
      if (rec) stuSel.value = rec.studentId;
    }
    setVal('purchase-date', rec ? rec.date : new Date().toISOString().slice(0, 10));
    setVal('purchase-content', rec ? rec.content : '');
    setVal('purchase-amount', rec ? rec.amount : '');
    const catSel = document.getElementById('purchase-category');
    if (catSel) catSel.value = rec ? rec.category : '项目';
    const projSel = document.getElementById('purchase-project');
    if (projSel) projSel.value = rec ? rec.project : '';
    setVal('purchase-pay', rec ? rec.payMethod : '');
    setVal('purchase-act', rec ? rec.activityCode : '');
    setVal('purchase-note', rec ? rec.note : '');
  }

  function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v == null ? '' : v; }

  function savePurchase() {
    const stuEl = document.getElementById('purchase-student');
    const dateEl = document.getElementById('purchase-date');
    const contentEl = document.getElementById('purchase-content');
    const amountEl = document.getElementById('purchase-amount');
    const catEl = document.getElementById('purchase-category');
    const projEl = document.getElementById('purchase-project');
    const payEl = document.getElementById('purchase-pay');
    const actEl = document.getElementById('purchase-act');
    const noteEl = document.getElementById('purchase-note');
    const studentId = stuEl ? stuEl.value : null;
    const content = contentEl ? contentEl.value.trim() : '';
    const amount = parseFloat(amountEl ? amountEl.value : '0');
    if (!studentId) { Toast.show('请选择学员', 'error'); return; }
    if (!content) { Toast.show('请填写消费内容', 'error'); return; }
    if (isNaN(amount) || amount <= 0) { Toast.show('请输入有效金额', 'error'); return; }
    const partial = {
      studentId: Number(studentId),
      date: dateEl ? dateEl.value : new Date().toISOString().slice(0, 10),
      content: content,
      amount: amount,
      category: catEl ? catEl.value : '项目',
      project: projEl ? projEl.value.trim() : '',
      payMethod: payEl ? payEl.value.trim() : '',
      activityCode: actEl ? actEl.value.trim() : '',
      note: noteEl ? noteEl.value.trim() : '',
    };
    if (editingId) {
      DB.updateLedger(editingId, partial);
      Toast.show('已更新该笔流水', 'success');
    } else {
      DB.addLedger(partial);
      Toast.show('已添加购买记录', 'success');
    }
    editingId = null;
    Modal.close('purchase-modal');
    render();
  }

  function cancelPurchase() {
    editingId = null;
    Modal.close('purchase-modal');
  }

  function deletePurchase(id) {
    const rec = DB.getAllLedger().find((r) => String(r.id) === String(id));
    if (!rec) return;
    if (!confirm('确定删除流水「' + (rec.content || rec.id) + '」吗？删除后消费总金额 / 剩余课时将自动重算，此操作不可恢复。')) return;
    DB.removeLedger(id);
    Toast.show('已删除该笔流水', 'success');
    render();
  }

  function exportLedger() {
    const rows = currentRows();
    if (!rows.length) { Toast.show('没有可导出的流水', 'error'); return; }
    if (typeof XLSX === 'undefined') { Toast.show('解析库未加载，无法导出（需联网）', 'error'); return; }
    const aoa = [['类型', '单号', '学员', '消费时间', '消费内容', '课时', '消费金额', '支付方式', '活动码', '备注']];
    rows.forEach((r) => {
      aoa.push([
        r.type === 'purchase' ? '购买' : r.type === 'adjust' ? '调整' : '初始',
        r.id, DB.studentName(r.studentId), r.date || '', r.content || '',
        r.sessions || 0, r.amount || 0, r.payMethod || '', r.activityCode || '', r.note || '',
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 24 }, { wch: 8 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '课程流水');
    const d = new Date();
    const fn = '玫瑰人生_课程流水_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.xlsx';
    XLSX.writeFile(wb, fn);
    Toast.show('已导出 ' + rows.length + ' 条流水', 'success');
  }

  function escapeHtml(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  return {
    render, setCat, setStudent, setKeyword, clearKeyword,
    openPurchase, editPurchase, savePurchase, cancelPurchase, deletePurchase, exportLedger,
  };
})();

Router.register('ledger', () => LedgerPage.render());
