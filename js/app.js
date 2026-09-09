/* ============================================================
 * app.js — 启动入口
 * 登录 / 注册 / 微信扫码 / 弹窗绑定 / 初始化路由
 * ============================================================ */
(function () {
  function bindLogin() {
    const btn = document.getElementById('login-btn');
    if (btn) btn.addEventListener('click', doLogin);
    const input = document.getElementById('login-username');
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  }

  async function doLogin() {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (!username) { Toast.show('请输入用户名', 'error'); return; }
    if (!password) { Toast.show('请输入密码', 'error'); return; }
    const btn = document.getElementById('login-btn');
    if (btn) { btn.disabled = true; btn.textContent = '登录中…'; }
    const res = await Auth.login(username, password);
    if (btn) { btn.disabled = false; btn.textContent = '登录系统'; }
    if (!res.ok) { Toast.show(res.msg, 'error'); return; }
    await Auth.afterLogin();
    Router.go('list');
  }

  function bindRegister() {
    const btn = document.getElementById('register-btn');
    if (btn) btn.addEventListener('click', doRegister);
  }

  async function doRegister() {
    const dn = document.getElementById('reg-displayname').value.trim();
    const u = document.getElementById('reg-username').value.trim();
    const p = document.getElementById('reg-password').value;
    const p2 = document.getElementById('reg-password2').value;
    const btn = document.getElementById('register-btn');
    if (btn) { btn.disabled = true; btn.textContent = '注册中…'; }
    const res = await Auth.register(u, p, p2, dn);
    if (btn) { btn.disabled = false; btn.textContent = '注册并创建账号'; }
    if (!res.ok) { Toast.show(res.msg, 'error'); return; }
    const tip = res.isFirst
      ? '注册成功，您已是管理员，请登录使用'
      : '注册成功（默认只读权限），请登录；管理员可在「权限管理」中提升您的角色';
    Toast.show(tip, 'success');
    Router.go('login');
  }

  function bindWechat() {
    const btn = document.getElementById('wechat-login-btn');
    if (btn) btn.addEventListener('click', () => {
      if (typeof Wechat !== 'undefined') Wechat.login();
      else Modal.open('qr-modal');
    });
    // 切换至账号密码登录
    const switchBtn = document.getElementById('qr-switch-account');
    if (switchBtn) switchBtn.addEventListener('click', () => {
      if (typeof Wechat !== 'undefined') Wechat.stopPolling();
      Modal.close('qr-modal');
    });
  }

  function bindModals() {
    // 关闭按钮
    document.querySelectorAll('.modal-close').forEach((b) => {
      b.addEventListener('click', (e) => {
        const overlay = e.target.closest('.modal-overlay');
        if (overlay) overlay.classList.remove('show');
      });
    });
    // 点击遮罩关闭
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('show'); });
    });
    // 新增学员确认
    const addConfirm = document.getElementById('add-confirm');
    if (addConfirm) addConfirm.addEventListener('click', addStudent);
    // 升单确认
    const upConfirm = document.getElementById('upgrade-confirm');
    if (upConfirm) upConfirm.addEventListener('click', () => DetailPage.confirmUpgrade());
    // 退出登录确认
    const logoutConfirm = document.getElementById('logout-confirm');
    if (logoutConfirm) logoutConfirm.addEventListener('click', doLogout);
  }

  function doLogout() {
    if (typeof Wechat !== 'undefined') Wechat.stopPolling();
    Modal.close('logout-modal');
    Auth.logout();
    Router.go('login');
  }

  function addStudent() {
    const name = document.getElementById('add-name').value.trim();
    const wxid = document.getElementById('add-wxid').value.trim();
    const city = document.getElementById('add-city').value.trim();
    const courseType = document.getElementById('add-course').value;
    if (!name) { Toast.show('请填写姓名', 'error'); return; }
    // 按模块字段建档：姓名写入 m1/m2（39800 再写 m5），其余留空待补录
    const fields = { m1_name: name, m1_wxid: wxid, m2_name: name, m2_city: city };
    if (courseType === '39800') fields.m5_name = name;
    DB.add(DB.create(courseType, fields));
    Modal.close('add-modal');
    document.getElementById('add-name').value = '';
    document.getElementById('add-wxid').value = '';
    document.getElementById('add-city').value = '';
    const modCount = DB.visibleModuleIdsForCourse(courseType).length;
    Toast.show('学员「' + name + '」已建档，已开通 ' + modCount + ' 个数据模块', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  async function init() {
    bindLogin();
    bindRegister();
    bindWechat();
    bindModals();

    Auth.restore();
    if (Auth.isLoggedIn()) {
      await Auth.afterLogin();
      const hashPage = Router.restoreFromHash();
      if (hashPage) Router.go(hashPage);
      else Router.go('list');
    } else {
      Router.go('login');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
