/* ============================================================
 * wechat.js — 微信真实授权（网站应用扫码登录）前端流程
 * 全局对象：Wechat
 *
 * 流程：
 *   1. 点击「微信登录」→ Wechat.login() 打开弹窗
 *   2. 调 /api/wechat/login 拿到 state + 授权 URL
 *   3. 把授权 URL 渲染成真实二维码，前端每 1.5s 轮询 /api/wechat/status
 *   4. 用户用微信 App 扫码并确认 → 微信回跳后端 /api/wechat/callback
 *      后端用 code 换 access_token + openid + userinfo，标记该 state 完成
 *   5. 前端轮询命中 → Auth.loginWechat() 完成登录并跳转
 *
 * 开发模式（后端未配置 AppID）：弹窗显示「模拟扫码」按钮，点击即走通流程。
 * ============================================================ */
const Wechat = (function () {
  let pollTimer = null;
  let currentState = null;

  function login() {
    if (typeof Modal === 'undefined') { Toast && Toast.show('系统未就绪', 'error'); return; }
    Modal.open('qr-modal');
    resetModal();
    setStatus('正在发起授权…');

    fetch('/api/wechat/login')
      .then((r) => r.json())
      .then((data) => {
        if (data.dev) {
          showDevMode(data.state);
        } else if (data.url) {
          renderQR(data.url);
          startPolling(data.state);
        } else {
          showError(data.message || '微信授权初始化失败');
        }
      })
      .catch(() => {
        showError('无法连接授权服务，请先运行 node server.js 并通过本地服务访问');
      });
  }

  function renderQR(url) {
    const box = document.getElementById('qr-image');
    if (box) box.innerHTML = '';
    setStatus('请使用微信扫一扫');
    if (window.QRCode && box) {
      try {
        new window.QRCode(box, { text: url, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
        return;
      } catch (e) { /* 退化到链接 */ }
    }
    // 退化方案：CDN 未加载时提供可点击链接
    if (box) {
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = '点击此处跳转微信授权';
      a.style.cssText = 'display:flex;align-items:center;justify-content:center;height:200px;color:var(--primary);font-size:14px;';
      box.appendChild(a);
    }
  }

  function showDevMode(state) {
    currentState = state;
    const box = document.getElementById('qr-image');
    if (box) box.innerHTML = '<div class="dev-qr-note">开发模式<br>未配置微信 AppID<br>点击下方按钮模拟扫码</div>';
    const devBtn = document.getElementById('qr-dev-scan');
    if (devBtn) devBtn.style.display = 'block';
    setStatus('开发模式：等待模拟扫码');
    startPolling(state);
  }

  function startPolling(state) {
    currentState = state;
    stopPolling();
    pollTimer = setInterval(() => {
      fetch('/api/wechat/status?state=' + encodeURIComponent(state))
        .then((r) => r.json())
        .then((d) => {
          if (d && d.ok) {
            stopPolling();
            setStatus('授权成功，正在登录…');
            if (typeof Auth !== 'undefined') {
              const res = Auth.loginWechat(d.user, d.role);
              if (!res.ok) { showError(res.msg || '登录失败'); return; }
            }
            setTimeout(() => {
              if (typeof Modal !== 'undefined') Modal.close('qr-modal');
              if (typeof Router !== 'undefined') Router.go('list');
            }, 600);
          } else if (d && d.error === 'expired') {
            stopPolling();
            showError('二维码已过期，请重新发起登录');
          }
        })
        .catch(() => { /* 轮询静默重试 */ });
    }, 1500);
  }

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function resetModal() {
    currentState = null;
    stopPolling();
    const box = document.getElementById('qr-image');
    if (box) box.innerHTML = '';
    const devBtn = document.getElementById('qr-dev-scan');
    if (devBtn) devBtn.style.display = 'none';
  }

  function setStatus(text) {
    const el = document.getElementById('qr-status');
    if (el) el.textContent = text;
  }

  function showError(text) {
    setStatus(text);
    if (typeof Toast !== 'undefined') Toast.show(text, 'error');
  }

  // 开发模式「模拟扫码」按钮回调
  function devScan() {
    if (!currentState) return;
    setStatus('模拟扫码中…');
    fetch('/api/wechat/dev-scan?state=' + encodeURIComponent(currentState))
      .catch(() => showError('模拟扫码失败，请确认服务已启动'));
  }

  return { login, devScan, stopPolling };
})();
