/* ============================================================
 * entry.js — 手动录入学员页（5980 / 39800 切换）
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
          '<div class="form-section">' +
            '<div class="form-section-title"><span class="num">1</span>顾客登记</div>' +
            '<div class="form-row">' +
              field('姓名', 'name', 'text', '请输入姓名', true) +
              field('微信号', 'wxid', 'text', '请输入微信号') +
            '</div>' +
            '<div class="form-row">' +
              field('手机号', 'phone', 'text', '请输入手机号') +
              field('加微信时间', 'wechatDate', 'date') +
            '</div>' +
            '<div class="form-row">' +
              field('城市', 'city', 'text', '请输入城市') +
              field('性别', 'gender', 'select', '', false, ['女', '男']) +
            '</div>' +
            '<div class="form-row">' +
              field('顾客等级', 'level', 'select', '', false, ['A', 'B', 'C']) +
              field('成交状态', 'dealStatus', 'select', '', false, ['已成交', '跟进中']) +
            '</div>' +
          '</div>' +
          '<div class="form-section">' +
            '<div class="form-section-title"><span class="num">2</span>门店资料</div>' +
            '<div class="form-row">' +
              field('门店面积', 'storeArea', 'text', '如 120㎡') +
              field('员工人数', 'storeStaff', 'text', '如 6 人') +
            '</div>' +
            '<div class="form-row">' +
              field('主营项目', 'storeMain', 'text', '如 皮肤管理') +
              field('来源', 'source', 'text', '如 老带新') +
            '</div>' +
          '</div>' +
          '<div class="form-section">' +
            '<div class="form-section-title"><span class="num">3</span>课程记录</div>' +
            '<div class="form-row">' +
              field('成交金额', 'amount', 'number', '如 5980') +
              field('上课时间', 'classDate', 'date') +
            '</div>' +
            '<div class="form-row">' +
              field('老带新', 'referrer', 'text', '推荐人姓名') +
              field('标签', 'tags', 'text', '如 高意向,复购') +
            '</div>' +
          '</div>' +
          (is39800 ? '' +
          '<div class="form-section rose-bg">' +
            '<div class="form-section-title"><span class="num">4</span>39800 系统课档案</div>' +
            '<div class="form-row">' +
              field('2024年业绩', 'perf2024', 'text', '如 ¥180万') +
              field('2025年业绩', 'perf2025', 'text', '如 ¥210万') +
            '</div>' +
            '<div class="form-row">' +
              field('门店总顾客', 'customers', 'text', '如 326 人') +
              field('团队人数', 'team', 'text', '如 8 人') +
            '</div>' +
            '<div class="form-row">' +
              field('核心优势', 'advantage', 'text', '如 技术口碑好') +
              field('备注', 'remark', 'text', '备注信息') +
            '</div>' +
          '</div>' : '' +
          '<div class="form-row" style="margin-top:8px;">' +
            field('生日', 'birthday', 'date') +
            field('', 'courseTypeHidden', 'hidden') +
          '</div>') +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-outline" onclick="Router.go(\'list\')">取消</button>' +
            '<button type="submit" class="btn btn-primary">保存并提交</button>' +
          '</div>' +
        '</form>' +
      '</div>';
  }

  function field(label, key, type, placeholder, required, options) {
    let control;
    if (type === 'select') {
      control = '<select class="form-input" name="' + key + '" ' + (required ? 'required' : '') + '>' +
        (options || []).map((o) => '<option value="' + o + '">' + o + '</option>').join('') + '</select>';
    } else if (type === 'hidden') {
      return '<input type="hidden" name="' + key + '" value="' + courseTab + '">';
    } else {
      control = '<input type="' + type + '" class="form-input" name="' + key + '" placeholder="' + (placeholder || '') + '" ' + (required ? 'required' : '') + '>';
    }
    return '<div class="form-group"><label class="form-label">' + label + (required ? ' *' : '') + '</label>' + control + '</div>';
  }

  function switchTab(tab) {
    courseTab = tab;
    render();
  }

  function submit(e) {
    e.preventDefault();
    const form = e.target;
    const data = {};
    new FormData(form).forEach((v, k) => { data[k] = v; });
    if (!data.name) { Toast.show('请填写学员姓名', 'error'); return; }
    const student = {
      name: data.name,
      phone: data.phone || '',
      wxid: data.wxid || '',
      city: data.city || '',
      gender: data.gender || '女',
      birthday: data.birthday || '',
      level: data.level || 'B',
      dealStatus: data.dealStatus || '跟进中',
      amount: Number(data.amount) || (courseTab === '39800' ? 39800 : 5980),
      courseType: courseTab,
      source: data.source || '',
      referrer: data.referrer || '-',
      tags: data.tags || '',
      remark: data.remark || '',
      wechatDate: data.wechatDate || '',
      classDate: data.classDate || '',
      upgraded: courseTab === '39800',
    };
    if (courseTab === '39800') {
      student.profile39800 = {
        perf2024: data.perf2024 || '-',
        perf2025: data.perf2025 || '-',
        customers: data.customers || '-',
        team: data.team || '-',
        advantage: data.advantage || '-',
      };
    }
    DB.add(student);
    Toast.show('学员「' + student.name + '」已录入', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  return { render, switchTab, submit };
})();

Router.register('entry-manual', () => EntryPage.render());
