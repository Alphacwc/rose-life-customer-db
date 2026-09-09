/* ============================================================
 * cloud.js — 网页端复用小程序同款 HTTP API 网关（方案 C 对称版）
 * 提供全局 window.Cloud：init() / setOpenid(o) / getOpenid() / call(name, data)
 * 所有云函数调用统一 POST 到 /api 网关，与小程序端共用同一后端通道。
 *
 * 与小程序端区别：小程序用 wx.request，网页端用浏览器原生 fetch（同源异步语义一致）。
 * 不再依赖 tcb-js-sdk（index.html 里的 tcb-js-sdk CDN 引用可保留无害，亦可后续移除）。
 * ============================================================ */
(function () {
  const ENV = 'rose-life-d0gkhtpe9a36a5c84'; // 云开发环境 ID（与云函数同环境）
  // 与小程序端相同的 /api 网关对外地址（控制台「HTTP 路由」生成的真实域名）
  const BASE_URL = 'https://rose-life-d0gkhtpe9a36a5c84-1453182439.ap-shanghai.app.tcloudbase.com/api';
  // CloudBase API Key（网页端专用 Publishable Key / 匿名身份 role:anon，权限受限、可安全公开；由控制台「客户端 Publishable Key」生成）
  const API_KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjI3OTc4Y2I2LTkwM2YtNDkxNS1iNjI1LTcyOTdlNmVjN2ZiZCJ9.eyJpc3MiOiJodHRwczovL3Jvc2UtbGlmZS1kMGdraHRwZTlhMzZhNWM4NC5hcC1zaGFuZ2hhaS50Y2ItYXBpLnRlbmNlbnRjbG91ZGFwaS5jb20iLCJzdWIiOiJhbm9uIiwiYXVkIjoicm9zZS1saWZlLWQwZ2todHBlOWEzNmE1Yzg0IiwiZXhwIjo0MDkwOTA4MDk3LCJpYXQiOjE3ODcyMjQ4OTcsIm5vbmNlIjoiSkpMZ3RTeGpURVdlM3BScFBrNkRBdyIsImF0X2hhc2giOiJKSkxndFN4alRFV2UzcFJwUGs2REF3IiwibmFtZSI6IkFub255bW91cyIsInNjb3BlIjoiYW5vbnltb3VzIiwicHJvamVjdF9pZCI6InJvc2UtbGlmZS1kMGdraHRwZTlhMzZhNWM4NCIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.bAcNZoktBKJ4_0zjfaIbMnFBlfz8A4lE29XwHAHfL8fanWFwES1VfYiOoExpXfmgl3CLiEdJMMm-M1RwhTdLd-QW4ofCiR-Xb356aGa_cx-x7VSD_axs3rBGUhh4QgLT7DD6JNN-Z__fjR7YfiP0Rwe9hq-MNQb-d0KP9hIyXOyYRjSgj6ywHRiv19BHJg4_IoPAajO9FrPb09vjQIvjSGVRJETiwE58IfjI5s_S_dP-hAkltQ8ASQXX2u9gJwIZn3Px_Y0k_KMCBZHG26WAwD4GxNoRYKLPF57usAdNuDgioHaAo71VORHpxwuE0Jc6no2mvE0VxaC0CdRUghGUKA';

  let openid = null;

  // init 不再需要 tcb 初始化，保留为兼容旧调用的 no-op
  async function init() { return; }

  // 统一调用云函数：POST /api，body = { name, data }
  // 成功：{ ok:true, ...result }；失败：{ ok:false, error }
  async function call(name, data) {
    const body = { name, data: Object.assign({ openid: openid }, data || {}) };
    try {
      const res = await fetch(BASE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': API_KEY },
        body: JSON.stringify(body),
      });
      const result = await res.json().catch(() => null);
      if (result && typeof result === 'object' && 'ok' in result) return result;
      // 业务函数未显式返回 ok 字段时，补一层 {ok:true} 以兼容 data.js 的 ok 判断
      return { ok: true, ...(result || {}) };
    } catch (e) {
      return { ok: false, error: (e && e.message) ? e.message : String(e) };
    }
  }

  window.Cloud = {
    ENV,
    init,
    setOpenid: function (o) { openid = o || null; },
    getOpenid: function () { return openid; },
    call,
  };
})();
