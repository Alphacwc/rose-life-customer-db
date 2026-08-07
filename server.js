/* ============================================================
 * server.js — 玫瑰人生客户库 · 本地服务 + 微信真实授权（网站应用扫码登录）
 *
 * 纯 Node 实现，无需安装任何依赖（使用内置 http / https / crypto / fs）。
 *
 * 真实微信授权（snsapi_login / qrconnect）前置条件：
 *   1. 在「微信开放平台」(open.weixin.qq.com) 注册「网站应用」，获得 AppID / AppSecret
 *      （需企业资质认证，审核费 300 元）
 *   2. 在开放平台后台把本服务的回调地址加入「授权回调域名」：
 *      回调地址 = publicBaseUrl + /api/wechat/callback
 *   3. 将 AppID / AppSecret 写入 config.local.json（已 gitignore，勿提交）
 *
 * 未配置 AppID 时自动进入「开发模式」：弹窗显示「模拟扫码」按钮，
 * 可完整走通 UI 流程，便于先验证交互。
 *
 * 启动：  node server.js       然后浏览器打开 http://localhost:3000
 * ============================================================ */
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;

/* -------------------- 配置加载（config.json → config.local.json → 环境变量） -------------------- */
function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8')); } catch (e) { /* 允许缺失 */ }
  let local = {};
  try { local = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.local.json'), 'utf8')); } catch (e) { /* 允许缺失 */ }
  const merge = Object.assign({}, cfg, local);
  return {
    appId: process.env.WECHAT_APPID || merge.appId || '',
    appSecret: process.env.WECHAT_SECRET || merge.appSecret || '',
    publicBaseUrl: process.env.PUBLIC_BASE_URL || merge.publicBaseUrl || `http://localhost:${PORT}`,
    defaultRole: process.env.DEFAULT_WECHAT_ROLE || merge.defaultWechatRole || 'sales',
    roleMap: merge.wechatRoleMap || {},
    sessionSecret: process.env.SESSION_SECRET || merge.sessionSecret || crypto.randomBytes(24).toString('hex'),
  };
}
const config = loadConfig();
const DEV_MODE = !config.appId || !config.appSecret;

/* -------------------- 内存态（演示用，生产应换 Redis/DB） -------------------- */
const pending = new Map(); // state -> { done, user, role, expires }
const STATE_TTL = 5 * 60 * 1000;

function newState() {
  const state = crypto.randomBytes(16).toString('hex');
  pending.set(state, { done: false, expires: Date.now() + STATE_TTL });
  return state;
}

/* -------------------- 工具：向微信 API 发 GET 请求 -------------------- */
function httpsGetJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(new Error('微信接口返回非 JSON: ' + body)); }
      });
    }).on('error', reject);
  });
}

/* -------------------- 微信授权回调页（手机扫码后微信服务器回跳） -------------------- */
function wechatCallbackHtml(ok, msg) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>微信授权</title>
<style>
  body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#F5E6E0;color:#1a1a1a;
        display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
  .card{background:#FDF8F6;border-radius:16px;padding:40px 48px;text-align:center;box-shadow:0 8px 32px rgba(107,31,42,.12)}
  .icon{font-size:48px;margin-bottom:12px}
  .t{font-size:18px;font-weight:600;margin-bottom:6px}
  .s{font-size:13px;color:#7a6a66}
</style></head>
<body><div class="card"><div class="icon">${ok ? '✅' : '⚠️'}</div>
<div class="t">${ok ? '授权成功' : '授权失败'}</div>
<div class="s">${msg}<br>请返回电脑端应用继续登录</div></div></body></html>`;
}

/* -------------------- API 路由 -------------------- */
async function handleApi(req, res, url) {
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };

  // 1) 发起登录：生成 state + 授权 URL（或开发模式）
  if (url.pathname === '/api/wechat/login' && req.method === 'GET') {
    const state = newState();
    if (DEV_MODE) {
      return send(200, { dev: true, state, message: '未配置微信 AppID，进入开发模式' });
    }
    const redirectUri = config.publicBaseUrl.replace(/\/$/, '') + '/api/wechat/callback';
    const authorizeUrl =
      'https://open.weixin.qq.com/connect/qrconnect' +
      '?appid=' + encodeURIComponent(config.appId) +
      '&redirect_uri=' + encodeURIComponent(redirectUri) +
      '&response_type=code&scope=snsapi_login&state=' + state + '#wechat_redirect';
    return send(200, { dev: false, state, url: authorizeUrl });
  }

  // 2) 微信回调：用 code 换 access_token + openid + userinfo
  if (url.pathname === '/api/wechat/callback' && req.method === 'GET') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const rec = state && pending.get(state);
    if (!rec || rec.expires < Date.now()) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(wechatCallbackHtml(false, '二维码已过期，请重新发起登录'));
    }
    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(wechatCallbackHtml(false, '缺少授权 code'));
    }
    try {
      const tokenUrl =
        'https://api.weixin.qq.com/sns/oauth2/access_token' +
        '?appid=' + encodeURIComponent(config.appId) +
        '&secret=' + encodeURIComponent(config.appSecret) +
        '&code=' + encodeURIComponent(code) +
        '&grant_type=authorization_code';
      const token = await httpsGetJson(tokenUrl);
      if (token.errcode) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(wechatCallbackHtml(false, '换取凭证失败: ' + token.errmsg));
      }
      const infoUrl =
        'https://api.weixin.qq.com/sns/userinfo' +
        '?access_token=' + encodeURIComponent(token.access_token) +
        '&openid=' + encodeURIComponent(token.openid) +
        '&lang=zh_CN';
      const info = await httpsGetJson(infoUrl);
      const role = config.roleMap[token.openid] || config.defaultRole;
      rec.done = true;
      rec.user = { openid: token.openid, nickname: info.nickname || '微信用户', headimgurl: info.headimgurl || '' };
      rec.role = role;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(wechatCallbackHtml(true, '已获取微信身份（' + (info.nickname || '微信用户') + '）'));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(wechatCallbackHtml(false, '授权异常: ' + e.message));
    }
  }

  // 3) 开发模式：模拟扫码成功
  if (url.pathname === '/api/wechat/dev-scan' && req.method === 'GET') {
    if (!DEV_MODE) { return send(404, { ok: false, error: 'not-dev' }); }
    const state = url.searchParams.get('state');
    const rec = state && pending.get(state);
    if (!rec) { return send(400, { ok: false, error: 'invalid-state' }); }
    rec.done = true;
    rec.user = { openid: 'dev_' + state.slice(0, 10), nickname: '微信用户(开发)', headimgurl: '' };
    rec.role = config.defaultRole;
    return send(200, { ok: true });
  }

  // 4) 前端轮询：当前 state 是否已完成授权
  if (url.pathname === '/api/wechat/status' && req.method === 'GET') {
    const state = url.searchParams.get('state');
    const rec = state && pending.get(state);
    if (!rec) { return send(200, { ok: false, pending: false, error: 'invalid-state' }); }
    if (rec.expires < Date.now()) { pending.delete(state); return send(200, { ok: false, pending: false, error: 'expired' }); }
    if (!rec.done) { return send(200, { ok: false, pending: true }); }
    const user = rec.user, role = rec.role;
    pending.delete(state); // 一次性消费
    return send(200, { ok: true, user, role });
  }

  return send(404, { ok: false, error: 'unknown-api' });
}

/* -------------------- 静态文件托管 -------------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf',
};

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  // 防目录穿越
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
}

/* -------------------- 启动 -------------------- */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
  } else {
    serveStatic(req, res, url);
  }
});

server.listen(PORT, () => {
  console.log('────────────────────────────────────────────');
  console.log('  玫瑰人生客户库 · 本地服务已启动');
  console.log('  访问： http://localhost:' + PORT);
  console.log('  微信授权模式： ' + (DEV_MODE ? '开发模式（未配置 AppID，可用模拟扫码）' : '真实授权（已读取 AppID/AppSecret）'));
  if (DEV_MODE) {
    console.log('  配置真实授权： 复制 config.json → config.local.json，填入 appId/appSecret');
    console.log('  并在微信开放平台设置授权回调域名： ' + config.publicBaseUrl.replace(/\/$/, '') + '/api/wechat/callback');
  }
  console.log('────────────────────────────────────────────');
});
