/* ============================================================
 * detail.js — 学员详情页
 * 查看 / 编辑（管理员）/ 删除（管理员）/ 升单（管理员+销售）
 * 注册到 Router: Router.register('detail', render)
 * 全局对象：DetailPage
 * ============================================================ */
const DetailPage = (function () {
  let editing = false;
  let currentId = null;
  let activeTab5980 = 'tab-register';
  let activeTab39800 = 'tab-survey';

  const EDIT_FIELDS = [
    { key: 'name', label: '姓名', type: 'text' },
    { key: 'phone', label: '手机号', type: 'text' },
    { key: 'wxid', label: '微信号', type: 'text' },
    { key: 'city', label: '城市', type: 'text' },
    { key: 'gender', label: '性别', type: 'select', options: ['女', '男'] },
    { key: 'birthday', label: '生日', type: 'date' },
    { key: 'level', label: '顾客等级', type: 'select', options: ['A', 'B', 'C'] },
    { key: 'dealStatus', label: '成交状态', type: 'select', options: ['已成交', '跟进中'] },
    { key: 'amount', label: '成交金额', type: 'number' },
    { key: 'courseType', label: '课程类型', type: 'select', options: ['5980', '39800'] },
    { key: 'referrer', label: '老带新', type: 'text' },
    { key: 'source', label: '来源', type: 'text' },
    { key: 'tags', label: '标签', type: 'text' },
    { key: 'wechatDate', label: '加微信时间', type: 'date' },
    { key: 'classDate', label: '上课时间', type: 'date' },
    { key: 'remark', label: '备注', type: 'text' },
  ];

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

    const levelTag = s.level === 'A' ? 'tag-primary' : s.level === 'B' ? 'tag-rose' : 'tag-outline';
    const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';

    // 操作按钮
    let actions = '';
    if (canDelete) actions += '<button class="btn btn-danger" onclick="DetailPage.deleteStudent()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>删除学员</button>';
    if (canEdit && !editing) actions += '<button class="btn btn-primary" onclick="DetailPage.startEdit()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>编辑学员</button>';
    if (editing) actions += '<button class="btn btn-primary" onclick="DetailPage.saveEdit()">保存</button><button class="btn btn-outline" onclick="DetailPage.cancelEdit()">取消</button>';
    actions += '<button class="btn btn-outline" onclick="Router.go(\'list\')">返回列表</button>';
    if (canUpgrade && s.courseType !== '39800') actions += '<button class="btn btn-primary" onclick="DetailPage.openUpgrade()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>升单为 39800 系统课</button>';

    // 5980 区块
    const sec5980 = editing ? editForm(s) : registerInfo(s);

    // 39800 区块
    let sec39800 = '';
    if (s.courseType === '39800') {
      const p = s.profile39800 || {};
      sec39800 = '' +
        '<div class="detail-section">' +
          '<div class="section-title">39800 系统课档案 <span class="tag tag-success" style="margin-left:8px;">已升级</span></div>' +
          '<div class="tabs">' +
            '<div class="tab ' + (activeTab39800 === 'tab-survey' ? 'active' : '') + '" onclick="DetailPage.switch39800(this,\'tab-survey\')">门店尽调</div>' +
            '<div class="tab ' + (activeTab39800 === 'tab-system' ? 'active' : '') + '" onclick="DetailPage.switch39800(this,\'tab-system\')">系统分析</div>' +
            '<div class="tab ' + (activeTab39800 === 'tab-followup' ? 'active' : '') + '" onclick="DetailPage.switch39800(this,\'tab-followup\')">课后回访</div>' +
          '</div>' +
          '<div class="detail-card ' + (activeTab39800 === 'tab-survey' ? '' : 'hidden') + '" id="tab-survey" style="background:var(--rose-light);"><div class="info-grid">' +
            infoItem('2024年业绩', p.perf2024 || '-') +
            infoItem('2025年业绩', p.perf2025 || '-') +
            infoItem('门店总顾客', (p.customers || '-') + ' 人') +
            infoItem('团队人数', (p.team || '-') + ' 人') +
            infoItem('核心优势', p.advantage || '-') +
          '</div></div>' +
          '<div class="detail-card ' + (activeTab39800 === 'tab-system' ? '' : 'hidden') + '" id="tab-system" style="background:var(--rose-light);"><div class="info-grid">' +
            infoItem('系统课进度', '已完成 80%') +
            infoItem('落地情况', '门店 SOP 已搭建') +
            infoItem('下阶段目标', '拓客模型跑通') +
          '</div></div>' +
          '<div class="detail-card ' + (activeTab39800 === 'tab-followup' ? '' : 'hidden') + '" id="tab-followup" style="background:var(--rose-light);"><div class="info-grid">' +
            infoItem('最近回访', '2025-02-10') +
            infoItem('回访反馈', '业绩环比提升 15%') +
            infoItem('待解决问题', '团队执行力待加强') +
          '</div></div>' +
        '</div>';
    } else {
      sec39800 = '' +
        '<div class="detail-section">' +
          '<div class="section-title">39800 系统课档案</div>' +
          '<div class="placeholder-card">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
            '<h4>尚未升级 39800 系统课</h4>' +
            '<p>该学员目前仅购买了 5980 基础课程<br>' + (canUpgrade ? '点击上方「升单」按钮可升级为系统课' : '如需升级请联系管理员') + '</p>' +
          '</div>' +
        '</div>';
    }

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
              '<span class="tag ' + levelTag + '">' + s.level + '类 · ' + s.dealStatus + '</span>' +
              '<span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span>' +
              (s.courseType === '39800' ? '<span class="tag tag-success">39800 已升级</span>' : '') +
              '<span><span class="label">微信：</span><span class="value">' + (s.wxid || '-') + '</span></span>' +
              '<span><span class="label">城市：</span><span class="value">' + (s.city || '-') + '</span></span>' +
              '<span><span class="label">成交金额：</span><span class="value" style="color:var(--primary);font-weight:700;">¥' + Number(s.amount || 0).toLocaleString() + '</span></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="detail-actions">' + actions + '</div>' +
        '<div class="detail-section">' +
          '<div class="section-title">5980 顾客档案</div>' +
          '<div class="tabs">' +
            '<div class="tab ' + (activeTab5980 === 'tab-register' ? 'active' : '') + '" onclick="DetailPage.switch5980(this,\'tab-register\')">顾客登记</div>' +
            '<div class="tab ' + (activeTab5980 === 'tab-store' ? 'active' : '') + '" onclick="DetailPage.switch5980(this,\'tab-store\')">门店资料</div>' +
            '<div class="tab ' + (activeTab5980 === 'tab-course' ? 'active' : '') + '" onclick="DetailPage.switch5980(this,\'tab-course\')">课程记录</div>' +
            '<div class="tab ' + (activeTab5980 === 'tab-analysis' ? 'active' : '') + '" onclick="DetailPage.switch5980(this,\'tab-analysis\')">课程分析</div>' +
          '</div>' +
          '<div class="detail-card ' + (activeTab5980 === 'tab-register' ? '' : 'hidden') + '" id="tab-register">' + sec5980 + '</div>' +
          '<div class="detail-card ' + (activeTab5980 === 'tab-store' ? '' : 'hidden') + '" id="tab-store"><div class="info-grid">' +
            infoItem('城市', s.city || '-') +
            infoItem('门店面积', '120㎡') +
            infoItem('员工人数', '6 人') +
            infoItem('主营项目', '皮肤管理、美甲美睫') +
          '</div></div>' +
          '<div class="detail-card ' + (activeTab5980 === 'tab-course' ? '' : 'hidden') + '" id="tab-course"><p style="color:var(--text-tertiary);">上课时间：' + (s.classDate || '-') + '</p></div>' +
          '<div class="detail-card ' + (activeTab5980 === 'tab-analysis' ? '' : 'hidden') + '" id="tab-analysis"><p style="color:var(--text-tertiary);">暂无课程分析</p></div>' +
        '</div>' +
        sec39800 +
      '</div>';
  }

  function infoItem(label, value) {
    return '<div class="info-item"><div class="label">' + label + '</div><div class="value">' + (value == null || value === '' ? '-' : value) + '</div></div>';
  }

  function registerInfo(s) {
    return '<div class="info-grid">' +
      infoItem('姓名', s.name) +
      infoItem('手机号', s.phone) +
      infoItem('微信号', s.wxid) +
      infoItem('城市', s.city) +
      infoItem('性别', s.gender) +
      infoItem('生日', s.birthday) +
      infoItem('顾客等级', s.level + '类') +
      infoItem('成交状态', s.dealStatus) +
      infoItem('成交金额', '¥' + Number(s.amount || 0).toLocaleString()) +
      infoItem('课程类型', s.courseType + ' 课程') +
      infoItem('老带新', s.referrer) +
      infoItem('来源', s.source) +
      infoItem('标签', s.tags) +
      infoItem('加微信时间', s.wechatDate) +
      infoItem('上课时间', s.classDate) +
      infoItem('备注', s.remark) +
    '</div>';
  }

  function editForm(s) {
    let html = '<div class="info-grid">';
    EDIT_FIELDS.forEach((f) => {
      const val = s[f.key] != null ? s[f.key] : '';
      let input;
      if (f.type === 'select') {
        input = '<select class="value-input" data-key="' + f.key + '">' +
          f.options.map((o) => '<option value="' + o + '" ' + (val === o ? 'selected' : '') + '>' + o + '</option>').join('') +
          '</select>';
      } else {
        input = '<input class="value-input" data-key="' + f.key + '" type="' + f.type + '" value="' + escapeAttr(val) + '">';
      }
      html += '<div class="info-item"><div class="label">' + f.label + '</div>' + input + '</div>';
    });
    html += '</div>';
    return html;
  }

  function escapeAttr(v) {
    return String(v).replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function startEdit() { editing = true; render(currentId); }
  function cancelEdit() { editing = false; render(currentId); }
  function saveEdit() {
    const inputs = document.querySelectorAll('#tab-register .value-input');
    const patch = {};
    inputs.forEach((inp) => { patch[inp.dataset.key] = inp.value; });
    if (patch.amount) patch.amount = Number(patch.amount) || 0;
    DB.update(currentId, patch);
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
    DB.update(currentId, {
      courseType: '39800',
      upgraded: true,
      amount: Math.max(Number(s.amount) || 0, 39800),
      profile39800: s.profile39800 || { perf2024: '-', perf2025: '-', customers: '-', team: '-', advantage: '-' },
    });
    Modal.close('upgrade-modal');
    Toast.show('升单成功：' + s.name + ' 已升级为 39800 系统课', 'success');
    render(currentId);
  }

  function switch5980(el, id) {
    activeTab5980 = id;
    el.parentElement.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    el.classList.add('active');
    ['tab-register', 'tab-store', 'tab-course', 'tab-analysis'].forEach((tid) => {
      const panel = document.getElementById(tid);
      if (panel) panel.classList.toggle('hidden', tid !== id);
    });
  }
  function switch39800(el, id) {
    activeTab39800 = id;
    el.parentElement.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    el.classList.add('active');
    ['tab-survey', 'tab-system', 'tab-followup'].forEach((tid) => {
      const panel = document.getElementById(tid);
      if (panel) panel.classList.toggle('hidden', tid !== id);
    });
  }

  return { render, startEdit, cancelEdit, saveEdit, deleteStudent, openUpgrade, confirmUpgrade, switch5980, switch39800 };
})();

Router.register('detail', (id) => DetailPage.render(id));
