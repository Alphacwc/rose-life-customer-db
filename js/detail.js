/* ============================================================
 * detail.js — 学员详情页（schema 驱动）
 * 查看 / 编辑（管理员）/ 删除（管理员）/ 升单（管理员+销售）
 * 注册到 Router: Router.register('detail', render)
 * 全局对象：DetailPage
 * ============================================================ */
const DetailPage = (function () {
  let editing = false;
  let currentId = null;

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
          '<div class="detail-info"><h2>' + (s.name || '未命名') + '</h2>' +
            '<div class="detail-meta">' +
              (s.level ? '<span class="tag ' + levelTag + '">' + s.level + '类 · ' + s.dealStatus + '</span>' : '<span class="tag tag-outline">' + s.dealStatus + '</span>') +
              '<span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span>' +
              (s.courseType === '39800' ? '<span class="tag tag-success">39800 已升级</span>' : '') +
              '<span><span class="label">微信：</span><span class="value">' + (s.wxid || '-') + '</span></span>' +
              '<span><span class="label">加微信时间：</span><span class="value">' + (s.wechatDate || '-') + '</span></span>' +
              '<span><span class="label">上课时间：</span><span class="value">' + (s.classDate || '-') + '</span></span>' +
              '<span><span class="label">成交金额：</span><span class="value" style="color:var(--primary);font-weight:700;">¥' + Number(s.amount || 0).toLocaleString() + '</span></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="detail-actions">' + actions + '</div>' +
        sections +
      '</div>';
  }

  function infoItem(label, value) {
    return '<div class="info-item"><div class="label">' + label + '</div><div class="value">' + (value == null || value === '' ? '-' : escapeHtml(String(value))) + '</div></div>';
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
      const groupsHtml = mod.groups.map((g) => {
        const body = '<div class="info-grid">' + g.fields.map((f) =>
          editing ? editItem(f, s.fields[f.key]) : infoItem(f.label, s.fields[f.key])
        ).join('') + '</div>';
        return '<div class="detail-subsection"><div class="subsection-title">' + g.title + '</div>' + body + '</div>';
      }).join('');
      return '<div class="detail-module"><div class="section-title">' + mod.title + '</div>' + groupsHtml + '</div>';
    }).join('');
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

  return { render, startEdit, cancelEdit, saveEdit, deleteStudent, openUpgrade, confirmUpgrade };
})();

Router.register('detail', (id) => DetailPage.render(id));
