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
 * 纯静态模式（双击 index.html，无后端）：自动进入前端模拟，无需服务。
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
        // 后端不可达 → 进入纯前端模拟模式（双击 index.html 也能用）
        showStaticDevMode();
      });
  }

  function renderQR(url) {
    const box = document.getElementById('qr-image');
    if (box) box.innerHTML = '';
    setStatus('授权状态 · 等待扫码');
    showFootnote();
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
      a.style.cssText = 'display:flex;align-items:center;justify-content:center;height:200px;color:var(--primary);font-size:14px;text-decoration:none;';
      box.appendChild(a);
    }
  }

  function showDevMode(state) {
    currentState = state;
    const box = document.getElementById('qr-image');
    if (box) box.innerHTML = '<div class="dev-qr-note">开发模式<br>未配置微信 AppID<br>点击下方按钮模拟扫码</div>';
    const devBtn = document.getElementById('qr-dev-scan');
    if (devBtn) devBtn.style.display = 'block';
    setStatus('授权状态 · 开发模式');
  }

  /**
   * 纯静态模式：双击 index.html 打开时后端不可达，直接在前端完成全部模拟。
   * 不依赖任何 API，生成假 state + 假用户，点按钮即完成登录。
   */
  function showStaticDevMode() {
    // 生成一个前端专用的假 state
    currentState = 'static_' + Date.now().toString(36);
    const box = document.getElementById('qr-image');
    if (box) {
      box.innerHTML = '<div class="dev-qr-note" style="padding:32px 20px;">' +
        '<div style="font-size:28px;margin-bottom:8px;">📱</div>' +
        '<div style="font-size:14px;color:var(--text-secondary);line-height:1.6;">' +
        '当前为离线预览模式<br>未连接到授权服务<br><br>' +
        '<span style="color:var(--primary);font-weight:500;">点击下方按钮模拟扫码登录</span></div></div>';
    }
    const devBtn = document.getElementById('qr-dev-scan');
    if (devBtn) {
      devBtn.style.display = 'block';
      devBtn.textContent = '📱 模拟扫码登录';
    }
    setStatus('授权状态 · 离线预览模式');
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
            setStatus('授权状态 · 授权成功');
            completeLogin(d.user, d.role);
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
    if (devBtn) { devBtn.style.display = 'none'; devBtn.textContent = '模拟扫码登录（开发模式）'; }
    hideFootnote();
  }

  function setStatus(text) {
    const el = document.getElementById('qr-status');
    if (el) el.textContent = text;
  }

  function showError(text) {
    setStatus(text);
    if (typeof Toast !== 'undefined') Toast.show(text, 'error');
  }

  function showFootnote() {
    const el = document.getElementById('qr-footnote');
    if (el) el.style.display = 'block';
  }

  function hideFootnote() {
    const el = document.getElementById('qr-footnote');
    if (el) el.style.display = 'none';
  }

  /** 完成登录的统一出口（角色由后端 auth_login 返回，不再前端指定） */
  async function completeLogin(user, role) {
    if (typeof Auth !== 'undefined') {
      const res = await Auth.loginWechat(user || mockUser());
      if (!res.ok) { showError(res.msg || '登录失败'); return; }
    }
    try { if (typeof Auth !== 'undefined' && Auth.afterLogin) await Auth.afterLogin(); } catch (e) {}
    if (typeof Modal !== 'undefined') Modal.close('qr-modal');
    if (typeof Router !== 'undefined') Router.go('list');
  }

  /** 纯静态模式用的假用户数据 */
  function mockUser() {
    return {
      openid: 'static_demo_' + Date.now().toString(36),
      nickname: '微信用户',
      headimgurl: ''
    };
  }

  // 「模拟扫码」按钮回调 — 兼容有后端和纯静态两种场景
  function devScan() {
    if (!currentState) return;
    setStatus('授权状态 · 扫码成功');

    // 尝试调后端 API（有服务时）
    fetch('/api/wechat/dev-scan?state=' + encodeURIComponent(currentState))
      .then(() => {
        // 有后端：等轮询命中即可，不用手动完成
        setStatus('授权状态 · 正在确认…');
      })
      .catch(() => {
        // 无后端（纯静态）：直接前端完成登录
        setTimeout(() => {
          setStatus('授权状态 · 授权成功');
          completeLogin(mockUser(), 'sales');
        }, 800);
      });
  }

  return { login, devScan, stopPolling };
})();
