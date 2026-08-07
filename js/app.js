/* ============================================================
 * app.js — 启动入口
 * 登录 / 注册 / 微信扫码 / 弹窗绑定 / 初始化路由
 * ============================================================ */
(function () {
  let selectedRole = 'admin';

  function bindRoleSelector() {
    document.querySelectorAll('.role-option').forEach((opt) => {
      opt.addEventListener('click', () => {
        document.querySelectorAll('.role-option').forEach((o) => o.classList.remove('active'));
        opt.classList.add('active');
        selectedRole = opt.dataset.role;
      });
    });
  }

  function bindLogin() {
    const btn = document.getElementById('login-btn');
    if (btn) btn.addEventListener('click', doLogin);
    const input = document.getElementById('login-username');
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  }

  function doLogin() {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (!username) { Toast.show('请输入用户名', 'error'); return; }
    if (!password) { Toast.show('请输入密码', 'error'); return; }
    const res = Auth.login(username, selectedRole);
    if (!res.ok) { Toast.show(res.msg, 'error'); return; }
    Router.go('list');
  }

  function bindRegister() {
    const btn = document.getElementById('register-btn');
    if (btn) btn.addEventListener('click', doRegister);
  }

  function doRegister() {
    const u = document.getElementById('reg-username').value.trim();
    const p = document.getElementById('reg-password').value;
    const p2 = document.getElementById('reg-password2').value;
    const res = Auth.register(u, p, p2);
    if (!res.ok) { Toast.show(res.msg, 'error'); return; }
    Toast.show('注册成功，请登录', 'success');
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
    const phone = document.getElementById('add-phone').value.trim();
    const region = document.getElementById('add-region').value.trim();
    const courseType = document.getElementById('add-course').value;
    if (!name) { Toast.show('请填写姓名', 'error'); return; }
    DB.add({
      name, wxid, phone, courseType, level: 'B', dealStatus: '跟进中',
      amount: courseType === '39800' ? 39800 : 5980, upgraded: courseType === '39800',
      city: region, gender: '女', referrer: '-', tags: '', source: '',
    });
    Modal.close('add-modal');
    document.getElementById('add-name').value = '';
    document.getElementById('add-wxid').value = '';
    document.getElementById('add-phone').value = '';
    document.getElementById('add-region').value = '';
    Toast.show('学员「' + name + '」已添加', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  function init() {
    bindRoleSelector();
    bindLogin();
    bindRegister();
    bindWechat();
    bindModals();

    Auth.restore();
    if (Auth.isLoggedIn()) {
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
