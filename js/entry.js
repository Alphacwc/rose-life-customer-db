/* ============================================================
 * entry.js — 手动录入学员页（5980 / 39800 切换，schema 驱动）
 * 注册到 Router: Router.register('entry-manual', render)
 * 全局对象：EntryPage
 * ============================================================ */
const EntryPage = (function () {
  let courseTab = '5980';

  function render() {
    if (!Auth.can('entry')) {
      const root = document.getElementById('content-entry-manual');
      root.innerHTML = '<div class="page-header"><h1>录入学员档案</h1></div><div class="page-body"><p style="color:var(--text-tertiary);">当前账号无录入权限。</p></div>';
      return;
    }
    const root = document.getElementById('content-entry-manual');
    const is39800 = courseTab === '39800';
    const modIds = DB.visibleModuleIdsForCourse(courseTab);

    let sections = modIds.map((mid, mi) => {
      const mod = DB.getModule(mid);
      const groupsHtml = mod.groups.map((g) => {
        const rows = g.fields.map((f) => field(f)).join('');
        const wrap = g.layout === 'cards' ? 'cmp-cards' : g.layout === 'benchmark' ? 'cmp-benchmark' : g.layout === 'steps' ? 'cmp-steps' : 'form-row';
        return '<div class="form-section"><div class="form-section-title"><span class="num">' + g.title.charAt(0) + '</span>' + g.title + '</div><div class="' + wrap + '">' + rows + '</div></div>';
      }).join('');
      return '' +
        '<div class="form-module ' + (is39800 && mi === 0 ? 'rose-bg' : '') + '">' +
          '<div class="form-module-title"><span class="mod-num">' + (mi + 1) + '</span>' + mod.title + ' <span class="mod-hint">（模块 · 共 ' + mod.groups.reduce((n, g) => n + g.fields.length, 0) + ' 个字段）</span></div>' +
          groupsHtml +
        '</div>';
    }).join('');

    root.innerHTML = '' +
      '<div class="page-header"><div style="display:flex;align-items:center;gap:12px;">' +
        '<button class="btn btn-ghost btn-sm" onclick="Router.go(\'list\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回学员列表</button>' +
        '<h1>录入学员档案</h1>' +
      '</div><div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="entry-tabs">' +
          '<button class="entry-tab ' + (!is39800 ? 'active' : '') + '" onclick="EntryPage.switchTab(\'5980\')">5980 课程</button>' +
          '<button class="entry-tab ' + (is39800 ? 'active rose' : '') + '" onclick="EntryPage.switchTab(\'39800\')">39800 系统课</button>' +
        '</div>' +
        '<form id="entry-form" onsubmit="EntryPage.submit(event)">' +
          sections +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-outline" onclick="Router.go(\'list\')">取消</button>' +
            '<button type="submit" class="btn btn-primary">保存并提交</button>' +
          '</div>' +
        '</form>' +
      '</div>';
  }

  function field(f) {
    const required = f.required ? 'required' : '';
    const ph = f.type === 'number' ? '如 5980' : f.type === 'date' ? '' : '请输入' + f.label;
    let control;
    if (f.type === 'select') {
      control = '<select class="form-input" name="' + f.key + '" ' + required + '>' +
        (f.options || []).map((o) => '<option value="' + o + '">' + o + '</option>').join('') + '</select>';
    } else if (f.type === 'textarea') {
      control = '<textarea class="form-input" name="' + f.key + '" rows="2" placeholder="' + ph + '" ' + required + '></textarea>';
    } else {
      control = '<input type="' + (f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text') + '" class="form-input" name="' + f.key + '" placeholder="' + ph + '" ' + required + '>';
    }
    return '<div class="form-group"><label class="form-label">' + f.label + (f.required ? ' *' : '') + '</label>' + control + '</div>';
  }

  function switchTab(tab) { courseTab = tab; render(); }

  function submit(e) {
    e.preventDefault();
    const form = e.target;
    const fields = {};
    new FormData(form).forEach((v, k) => { fields[k] = v; });
    const nameKey = courseTab === '39800' ? 'm5_name' : 'm1_name';
    if (!fields[nameKey]) { Toast.show('请填写' + (courseTab === '39800' ? '顾客姓名' : '姓名'), 'error'); return; }
    const student = DB.create(courseTab, fields);
    DB.add(student);
    Toast.show('学员「' + student.name + '」已录入', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  return { render, switchTab, submit };
})();

Router.register('entry-manual', () => EntryPage.render());
