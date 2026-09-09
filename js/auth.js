/* ============================================================
 * auth.js — 登录 / 注册 / 角色 / 权限控制
 * 全局对象：Auth
 *
 * 权限矩阵：
 *   管理员 admin   : 查询 + 录入 + 升单 + 编辑 + 删除 + 导出 + 课程流水增改删 + 权限管理
 *   销售   sales   : 查询 + 录入 + 升单 + 编辑学员信息 + 导出（无删除学员、无课程流水增改删）
 *   其他   viewer  : 仅查询 + 导出 + 课程流水查看（无录入、升单、编辑、删除、流水增改删）
 *
 * 角色一律由后端 users 表决定，前端不再自选：
 *   - 账号密码登录：Cloud.call('auth_login', {username,password}) → 后端返回真实 role
 *   - 微信登录：Cloud.call('auth_login', {name}) → 后端返回真实 role（新用户默认 viewer）
 *   - 注册：Cloud.call('user_register', {username,password}) → 首个注册账号自动为 admin，其余默认 viewer
 * ============================================================ */
const Auth = (function () {
  const KEY = 'rose_life_auth_v1';
  const PERMISSIONS = {
    admin:  { view: true,  search: true,  export: true, entry: true,  upgrade: true,  edit: true,  delete: true,  ledgerEdit: true,  viewAuthor: true,  uploadImage: true  },
    // 销售：可查询/录入/升单/导出/编辑学员信息，但无删除学员、无课程流水增改删权限
    sales:  { view: true,  search: true,  export: true, entry: true,  upgrade: true,  edit: true,  delete: false, ledgerEdit: false, uploadImage: true },
    viewer: { view: true,  search: true,  export: true, entry: false, upgrade: false, edit: false, delete: false, ledgerEdit: false },
  };
  const ROLE_LABELS = { admin: '管理员', sales: '销售', viewer: '其他账号(只读)' };
  const ROLE_AVATAR = { admin: '管', sales: '销', viewer: '查' };

  let current = null;

  function restore() {
    try {
      current = JSON.parse(localStorage.getItem(KEY));
    } catch (e) {
      current = null;
    }
    return current;
  }

  // 账号密码登录：角色由后端返回，前端不再自选
  async function login(username, password) {
    if (!username || !username.trim()) return { ok: false, msg: '请输入用户名' };
    if (!password) return { ok: false, msg: '请输入密码' };
    let res;
    try {
      res = await Cloud.call('auth_login', { username: username.trim(), password });
    } catch (e) {
      return { ok: false, msg: '网络错误，请确认已部署后端 /api' };
    }
    if (!res || !res.ok) return { ok: false, msg: (res && res.error) || '登录失败' };
    current = { username: username.trim(), role: res.role, openid: 'local:' + username.trim(), displayName: (res && res.display_name) || '' };
    localStorage.setItem(KEY, JSON.stringify(current));
    if (typeof Cloud !== 'undefined' && Cloud) Cloud.setOpenid(current.openid);
    return { ok: true };
  }

  // 微信真实授权登录：角色由后端返回（去掉前端自选 role）
  async function loginWechat(user) {
    if (!user || !user.openid) return { ok: false, msg: '授权信息无效' };
    if (typeof Cloud !== 'undefined' && Cloud) Cloud.setOpenid(user.openid);
    let res;
    try {
      res = await Cloud.call('auth_login', { name: (user.nickname) || '' });
    } catch (e) {
      return { ok: false, msg: '网络错误，请确认已部署后端 /api' };
    }
    const role = (res && res.ok && res.role) ? res.role : 'viewer';
    current = {
      username: user.nickname || '微信用户',
      role,
      displayName: (res && res.ok && res.display_name) ? res.display_name : (user.nickname || ''),
      wechat: { openid: user.openid, nickname: user.nickname, headimgurl: user.headimgurl || '' },
    };
    localStorage.setItem(KEY, JSON.stringify(current));
    return { ok: true };
  }

  function headimgurl() { return current && current.wechat ? current.wechat.headimgurl : ''; }

  // 计算当前账号对应的 openid：微信登录用真实 openid；账号密码登录用 local: 前缀占位
  function openidForCurrent() {
    if (current && current.wechat && current.wechat.openid) return current.wechat.openid;
    if (current && current.openid) return current.openid;
    if (current && current.username) return 'local:' + current.username;
    return null;
  }

  // 登录后调用：设置 openid 并等待 DB.init() 从云端拉取全量数据（失败自动回退本地种子）
  async function afterLogin() {
    const oid = openidForCurrent();
    if (oid && typeof Cloud !== 'undefined' && Cloud) Cloud.setOpenid(oid);
    try { if (typeof DB !== 'undefined' && DB && DB.init) await DB.init(); }
    catch (e) { console.error('[Auth] DB.init 失败（已回退本地数据）', e); }
  }

  // 注册：默认 viewer（首个注册账号后端自动置为 admin）。账号/密码/真实姓名落库到后端 users 表。
  async function register(username, password, password2, displayName) {
    if (!displayName || !displayName.trim()) return { ok: false, msg: '请填写真实姓名' };
    if (!username || !username.trim()) return { ok: false, msg: '请填写用户名' };
    if (!password) return { ok: false, msg: '请填写密码' };
    if (password !== password2) return { ok: false, msg: '两次密码不一致' };
    let res;
    try {
      res = await Cloud.call('user_register', { username: username.trim(), password, display_name: displayName.trim() });
    } catch (e) {
      return { ok: false, msg: '网络错误，请确认已部署后端 /api' };
    }
    if (!res || !res.ok) return { ok: false, msg: (res && res.error) || '注册失败' };
    return { ok: true, role: res.role, isFirst: res.isFirst };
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
  function displayName() { return (current && current.displayName) ? current.displayName : ''; }
  function label() { return current ? ROLE_LABELS[current.role] : ''; }
  function avatar() {
    if (!current) return '';
    const dn = current.displayName;
    if (dn && dn.trim()) return dn.trim().charAt(0);
    return ROLE_AVATAR[current.role] || '';
  }
  function isLoggedIn() { return !!current; }

  // 侧边栏菜单（按角色；权限管理仅管理员可见）
  function navItems() {
    if (!current) return [];
    const logoutItem = { page: 'logout', label: '退出登录', icon: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', logout: true };
    if (current.role === 'sales') {
      return [
        { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
        { page: 'leads', label: '客资表', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 11h-6M19 8v6' },
        { page: 'entry-import', label: '导入数据', icon: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12' },
        { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
        logoutItem,
      ];
    }
    if (current.role === 'viewer') {
      return [
        { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
        { page: 'leads', label: '客资表', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 11h-6M19 8v6' },
        { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
        logoutItem,
      ];
    }
    // admin
    return [
      { page: 'list', label: '学员列表', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
      { page: 'leads', label: '客资表', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 11h-6M19 8v6' },
      { page: 'entry-import', label: '导入数据', icon: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12' },
      { page: 'ledger', label: '课程流水', icon: 'M9 17V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8M9 13h6M5 21h14' },
      { page: 'components', label: '模板管理', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z' },
      { page: 'permissions', label: '权限管理', icon: 'M12 15v2m-6 4h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2zm9-14V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v2' },
      { page: 'logout', label: '退出登录', icon: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', logout: true },
    ];
  }

  return {
    PERMISSIONS, ROLE_LABELS,
    restore, login, register, logout, afterLogin,
    can, role, username, displayName, label, avatar, isLoggedIn, navItems, loginWechat, headimgurl,
  };
})();
