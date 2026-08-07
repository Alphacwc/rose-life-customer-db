# 玫瑰人生 客户库 DEMO

玫瑰人生（LANIE EN ROSE）客户档案管理系统前端 DEMO —— **可真实录入、查询、导出**，并支持**微信真实授权登录**。

## 功能## 👀 别人打开本仓库，3 步上手

> 这是演示原型，**登录不校验密码**，谁都能直接进。数据存在各自浏览器本地，互不共享。

**第 1 步 · 拿代码**
仓库页面点绿色 **Code** → **Download ZIP**（解压即可，不用装 Git）。

**第 2 步 · 选一种方式打开**
| 方式 | 操作 | 微信登录 |
|---|---|---|
| 最简单 | 双击解压后的 `index.html` | ❌ 不可用（需后端） |
| 完整功能 | 装 Node.js → 进目录运行 `node server.js` → 浏览器开 `http://localhost:3000` | ✅ 开发模式（模拟扫码） |
| 在线分享 | 仓库 Settings → Pages → Source 选 `main`/`(root)` → Save，访问 `https://alphacwc.github.io/rose-life-customer-db` | ❌ Pages 为纯静态 |

**第 3 步 · 登录体验**
登录页填 **用户名 + 密码（随便填，如 `123`）+ 选角色** 即可进入：
- **管理员**：全部权限（增删改查 + 升单 + 导出）
- **销售**：查询 / 录入 / 升单 / 导出（**无编辑、无删除**）
- **其他账号**：仅查询 / 导出

想体验完整微信扫码流程，用「完整功能」方式打开，弹窗里点 **📱 模拟扫码登录** 即可。

- **录入**：手动表单录入（5980 / 39800 切换）、Excel 批量导入（拖拽 / 选择文件，真实解析）
- **查询**：列表搜索（姓名 / 手机号 / 微信号 / 城市）+ 等级 / 状态筛选 + 分页
- **导出**：当前列表或全部学员导出为 `.xlsx`
- **详情**：查看 / 编辑（管理员）/ 删除（管理员）/ 升单 5980 → 39800（管理员 + 销售）
- **权限**：按角色显隐按钮
  - 管理员：查询 + 录入 + 升单 + 编辑 + 删除 + 导出
  - 销售：查询 + 录入 + 升单 + 导出（无编辑、无删除）
  - 其他账号：仅查询 + 导出
- **微信真实授权**：点击「微信登录」→ 弹出真实授权二维码（网站应用扫码登录 snsapi_login）→ 微信内确认 → 自动登录
- **数据持久化**：浏览器 `localStorage`，刷新不丢

## 使用方式

### 方式一：仅本地预览（无微信登录）
直接双击 `index.html` 在浏览器中打开即可（需联网以加载 SheetJS 解析库、字体与二维码库）。
> 此方式下「微信登录」按钮会提示需启动本地服务。

### 方式二：启动本地服务（含微信真实授权）
微信授权需要后端交换 `code`，必须通过本地服务访问：

```bash
cd rose-life-demo
node server.js
# 浏览器打开 http://localhost:3000
```

> 若要清空演示数据：浏览器控制台执行 `localStorage.clear()` 后刷新，将重新生成 8 条示例学员。

## 微信真实授权配置

本项目采用微信开放平台「网站应用」扫码登录（`snsapi_login`）。**前置条件：**

1. 在 [微信开放平台](https://open.weixin.qq.com) 注册「网站应用」，获取 `AppID` / `AppSecret`（需企业资质认证，审核费 300 元）。
2. 在开放平台后台把回调域名加入「授权回调域名」，回调地址为：
   `http://你的域名或localhost:3000/api/wechat/callback`
3. 复制 `config.local.json.example` 为 `config.local.json`（已 gitignore，勿提交），填入 `appId` / `appSecret`；
   或用环境变量 `WECHAT_APPID` / `WECHAT_SECRET` / `PUBLIC_BASE_URL` 注入。

**未配置 AppID 时自动进入「开发模式」**：弹窗显示「模拟扫码登录」按钮，可完整走通 UI 流程，便于先验证交互再接真实凭证。

扫码完成后，后端用 `code` 换取 `access_token` + `openid` + 昵称头像，弹窗轮询拿到结果即登录。
微信用户的角色通过 `config.local.json` 的 `wechatRoleMap`（openid → 角色）映射，未匹配者使用 `defaultWechatRole`（默认 `sales`）。

## 登录说明

- 账号密码登录：用户名 / 密码可任意填写（DEMO 不校验真实账号），登录前选择角色
- 注册账号默认角色为「销售」
- 微信登录：扫码后在微信内点击「确认登录」即可，角色按上述映射

## 技术栈

- 多文件原生 HTML + CSS + JavaScript（无构建步骤）
- `server.js`：纯 Node 后端（无依赖），托管静态资源 + 微信 OAuth 交换 + 状态轮询
- SheetJS（xlsx.js）：浏览器端 Excel 解析 / 导出（CDN）
- qrcodejs：授权 URL 渲染为二维码（CDN，缺失时退化为链接）
- 数据层：`localStorage`

## 目录结构

```
rose-life-demo/
├── index.html            # 页面骨架 + 静态容器 + 弹窗
├── server.js             # 本地服务 + 微信真实授权后端（无依赖）
├── config.json           # 配置（appId 等留空=开发模式，可提交）
├── config.local.json.example  # 真实配置模板（复制为 config.local.json 后填写）
├── css/
│   └── style.css         # 设计系统（侘寂风：颜色/字体/间距变量）
├── js/
│   ├── data.js           # 数据层：localStorage 读写 + 字段定义 + 示例数据 + 增删改查
│   ├── auth.js           # 登录 / 注册 / 角色 / 权限控制（含微信登录）
│   ├── wechat.js         # 微信真实授权前端流程（弹窗 / 二维码 / 轮询）
│   ├── modal.js          # 弹窗管理 + Toast 提示
│   ├── router.js         # SPA 路由：页面切换 + 侧边栏渲染
│   ├── list.js           # 学员列表页：渲染 / 搜索 / 筛选 / 批量删除
│   ├── detail.js         # 学员详情页：查看 / 编辑 / 删除 / 升单
│   ├── entry.js          # 手动录入页（5980 / 39800 切换）
│   ├── import.js         # Excel 导入（SheetJS 真实解析）+ 模板下载 + 预览
│   ├── export.js         # 导出 .xlsx
│   └── app.js            # 启动入口：登录 / 注册 / 微信 / 弹窗绑定
└── assets/               # 图片与 SVG 资源
```

## 设计说明

- 设计风格：侘寂风（Wabi-sabi），自然大地色系
- 主色：#6B1F2A（玫瑰深红）
- 背景：#F5E6E0（暖米）/ 表面：#FDF8F6（浅米白）
- 字体：Noto Serif SC（中文）+ Inter（数字/英文）
