/* ============================================================
 * modal.js — 弹窗管理 + Toast 提示
 * 全局对象：Modal, Toast
 * ============================================================ */
const Modal = (function () {
  function open(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('show');
  }
  function close(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('show');
  }
  function closeAll() {
    document.querySelectorAll('.modal-overlay').forEach((el) => el.classList.remove('show'));
  }
  return { open, close, closeAll };
})();

const Toast = (function () {
  let container = null;
  function ensure() {
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    return container;
  }
  function show(msg, type) {
    const c = ensure();
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    c.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 300);
    }, 2200);
  }
  return { show };
})();
