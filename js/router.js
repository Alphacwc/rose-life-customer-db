/* ============================================================
 * router.js — SPA 路由：页面切换 + 侧边栏渲染
 * 全局对象：Router
 * 页面模块需向 Router.register(page, fn) 注册渲染函数
 * ============================================================ */
const Router = (function () {
  const PAGE_MAP = {
    'list': 'content-list',
    'detail': 'content-detail',
    'entry-manual': 'content-entry-manual',
    'entry-import': 'content-entry-import',
    'import-preview': 'content-import-preview',
    'ledger': 'content-ledger',
    'leads': 'content-leads',
    'components': 'content-components',
    'permissions': 'content-permissions',
  };
  const renderers = {};
  let current = 'login';
  let detailId = null;

  function register(page, fn) {
    renderers[page] = fn;
  }

  function renderSidebar() {
    const nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    const items = Auth.navItems();
    nav.innerHTML = items.map((it) => {
      const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + it.icon + '"/></svg>';
      const handler = it.logout
        ? 'Modal.open(\'logout-modal\')'
        : 'Router.go(\'' + it.page + '\')';
      return '<div class="sidebar-item" data-page="' + it.page + '" onclick="' + handler + '">' + icon + '<span>' + it.label + '</span></div>';
    }).join('');
  }

  function setActive(page) {
    document.querySelectorAll('.sidebar-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.page === page);
    });
  }

  function updateUserBadge() {
    const badges = document.querySelectorAll('.user-badge');
    badges.forEach((b) => {
      b.textContent = (Auth.displayName() || Auth.username()) + '（' + Auth.label() + '）';
      b.classList.toggle('viewer', Auth.role() === 'viewer');
    });
    const avatars = document.querySelectorAll('.user-avatar');
    avatars.forEach((a) => { a.textContent = Auth.avatar(); });
  }

  function go(page, param) {
    // 认证页
    if (page === 'login' || page === 'register') {
      document.querySelectorAll('.page-view').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('.content-page').forEach((el) => el.classList.add('hidden'));
      document.getElementById('page-' + page).classList.add('active');
      current = page;
      if (location) location.hash = page;
      return;
    }

    // 业务页（需登录）
    if (!Auth.isLoggedIn()) {
      Router.go('login');
      return;
    }

    document.querySelectorAll('.page-view').forEach((el) => el.classList.remove('active'));
    document.getElementById('page-admin').classList.add('active');
    document.querySelectorAll('.content-page').forEach((el) => el.classList.add('hidden'));

    const contentId = PAGE_MAP[page];
    if (contentId) {
      const el = document.getElementById(contentId);
      if (el) el.classList.remove('hidden');
    }

    if (page === 'detail') detailId = param;
    current = page;

    if (renderers[page]) renderers[page](param);

    renderSidebar();
    setActive(page);
    updateUserBadge();
    window.scrollTo(0, 0);
    if (location) location.hash = page;
  }

  function getCurrent() { return current; }
  function getDetailId() { return detailId; }

  // 根据 hash 恢复页面
  function restoreFromHash() {
    const h = location.hash.replace('#', '');
    if (h && PAGE_MAP[h]) return h;
    return null;
  }

  return { register, go, renderSidebar, setActive, getCurrent, getDetailId, restoreFromHash };
})();
