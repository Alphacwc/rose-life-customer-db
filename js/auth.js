/* ============================================================
 * auth.js — 登录 / 注册 / 角色 / 权限控制
 * 全局对象：Auth
 *
 * 权限矩阵：
 *   管理员 admin   : 查询 + 录入 + 升单 + 编辑 + 删除 + 导出 + 课程流水增改删
 *   销售   sales   : 查询 + 录入 + 升单 + 编辑学员信息 + 导出（无删除学员、无课程流水增改删）
 *   其他   viewer  : 仅查询 + 导出 + 课程流水查看（无录入、升单、编辑、删除、流水增改删）
 * ============================================================ */
const Auth = (function () {
  const KEY = 'rose_life_auth_v1';
  const PERMISSIONS = {
    admin:  { view: true,  search: true,  export: true, entry: true,  upgrade: true,  edit: true,  delete: true,  ledgerEdit: true  },
    // 销售：可查询/录入/升单/导出/编辑学员信息，但无删除学员、无课程流水增改删权限
    sales:  { view: true,  search: true,  export: true, entry: true,  upgrade: true,  edit: true,  delete: false, ledgerEdit: false },
    viewer: { view: true,  search: true,  export: true, entry: false, upgrade: false, edit: false, delete: false, ledgerEdit: false },
  };
  const ROLE_LABELS = { admin: '管理员', sales: '销售', viewer: '其他账号' };
  const ROLE_AVATAR = { admin: '管', sales: '销', viewer: '查' };

  // 已注册账号（演示用，存在 localStorage）
  const USERS_KEY = 'rose_life_users_v1';
  function getUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveUsers(u) { localStorage.setItem(USERS_KEY, JSON.stringify(u)); }

  let current = null;

  function restore() {
    try {
      current = JSON.parse(localStorage.getItem(KEY));
    } catch (e) {
      current = null;
    }
    return current;
  }

  function login(username, role) {
    if (!username) return { ok: false, msg: '请输入用户名' };
    if (!PERMISSIONS[role]) return { ok: false, msg: '请选择角色' };
    current = { username, role };
    localStorage.setItem(KEY, JSON.stringify(current));
    return { ok: true };
  }

  // 微信真实授权登录：user = { openid, nickname, headimgurl }
  function loginWechat(user, role) {
    if (!user || !user.openid) return { ok: false, msg: '授权信息无效' };
    const finalRole = PERMISSIONS[role] ? role : 'sales';
    current = {
      username: user.nickname || '微信用户',
      role: finalRole,
      wechat: { openid: user.openid, nickname: user.nickname, headimgurl: user.headimgurl || '' },
    };
    localStorage.setItem(KEY, JSON.stringify(current));
    return { ok: true };
  }

  function headimgurl() { return current && current.wechat ? current.wechat.headimgurl : ''; }

  function register(username, password, password2) {
    if (!username || !password) return { ok: false, msg: '请填写完整信息' };
    if (password !== password2) return { ok: false, msg: '两次密码不一致' };
    const users = getUsers();
    if (users[username]) return { ok: false, msg: '该用户名已存在' };
    users[username] = { username, password, role: 'sales', createdAt: new Date().toISOString().slice(0, 10) };
    saveUsers(users);
    return { ok: true };
  }

  function logout() {
    current = null;
    localStorage.removeItem(KEY);
  }

  function can(action) {
    if (!current) return false;
    const p = PERMISSIONS[current.role];
    return !!(p && p[action]);
  }

  function role() { return current ? current.role : null; }
  function username() { return current ? current.username : ''; }
  function label() { return current ? ROLE_LABELS[current.role] : ''; }
  function avatar() { return current ? ROLE_AVATAR[current.role] : ''; }
  function isLoggedIn() { return !!current; }

  // 侧边栏菜单（按角色）
  function navItems() {
    if (!current) return [];
    const logoutItem = { page: 'logout', label: '退出登录', icon: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', logout: true };
    if (current.role === 'sales') {
      return [
        { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
        { page: 'entry-import', label: '导入数据', icon: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12' },
        { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
        logoutItem,
      ];
    }
    if (current.role === 'viewer') {
      return [
        { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
        { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
        logoutItem,
      ];
    }
    // admin
    return [
      { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
      { page: 'entry-import', label: '导入数据', icon: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12' },
      { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
      { page: 'components', label: '模板管理', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z' },
      { page: 'logout', label: '退出登录', icon: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', logout: true },
    ];
  }

  return {
    PERMISSIONS, ROLE_LABELS,
    restore, login, register, logout,
    can, role, username, label, avatar, isLoggedIn, navItems, loginWechat, headimgurl,
  };
})();
