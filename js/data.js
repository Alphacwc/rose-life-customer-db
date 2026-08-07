/* ============================================================
 * data.js — 数据层（schema 驱动，严格对齐 Excel 表头）
 * 字段展示标签 = Excel 原文字；内部 key = 稳定 id；按 Excel 分组折叠
 * 记录形态：{ id, courseType, name, fields:{key:value}, createdAt, updatedAt }
 * 全局对象：DB
 * ============================================================ */
const DB = (function () {
  const KEY = 'rose_life_students_v2';

  // ---------- 两张目标表的 schema（标签严格 = Excel 原字） ----------
  const SCHEMAS = {
    '5980': {
      label: '5980 顾客登记表',
      sheetTitle: '客资分析表',
      groups: [
        {
          title: '顾客登记',
          fields: [
            { key: 't1_seq', label: '序号', type: 'number' },
            { key: 't1_wechatDate', label: '加微信时间', type: 'date' },
            { key: 't1_wxid', label: '微信号', type: 'text' },
            { key: 't1_name', label: '姓名', type: 'text', required: true },
            { key: 't1_comm1', label: '第一次沟通内容（需求/卡点/数据）', type: 'textarea' },
            { key: 't1_comm2', label: '再次跟进内容（互动方式）资料/参观视频/好评视频', type: 'textarea' },
          ],
        },
        {
          title: '成交跟进',
          fields: [
            { key: 't1_level', label: '顾客等级', type: 'select', options: ['A类客户（高意向）', 'B类客户（认可但犹豫）', 'C类客户（观望）'] },
            { key: 't1_noreason', label: '未成交原因', type: 'text' },
            { key: 't1_dealDate', label: '成交时间', type: 'date' },
            { key: 't1_amount', label: '成交金额', type: 'number' },
            { key: 't1_classDate', label: '上课时间', type: 'date' },
          ],
        },
        {
          title: '升单与转介绍',
          fields: [
            { key: 't1_upgrade_time', label: '升单 — 时间', type: 'text', aliases: ['时间', '升单时间'] },
            { key: 't1_upgrade_plan', label: '升单 — 方案', type: 'textarea', aliases: ['方案', '升单方案'] },
            { key: 't1_upgrade_tutor', label: '升单 — 助教', type: 'text', aliases: ['助教', '升单助教'] },
            { key: 't1_referrer', label: '老带新', type: 'text' },
          ],
        },
      ],
    },
    '39800': {
      label: '39800 系统资料收集',
      sheetTitle: '磨系统资料收集表',
      groups: [
        {
          title: '学员信息',
          fields: [
            { key: 't2_name', label: '顾客姓名', type: 'text', required: true },
          ],
        },
        {
          title: '门店基础经营数据',
          fields: [
            { key: 't2_perf2024', label: '2024年业绩', type: 'text' },
            { key: 't2_profit2024', label: '2024年利润', type: 'text' },
            { key: 't2_perf2025', label: '2025年业绩', type: 'text' },
            { key: 't2_profit2025', label: '2025年利润', type: 'text' },
            { key: 't2_perf2026', label: '2026年业绩', type: 'text' },
            { key: 't2_profit2026', label: '2026年利润', type: 'text' },
          ],
        },
        {
          title: '顾客资产盘点',
          fields: [
            { key: 't2_totalCustomers', label: '门店总顾客数量', type: 'text' },
            { key: 't2_visit2025', label: '2025年到店顾客总数', type: 'text' },
            { key: 't2_visit2026', label: '2026年至今到店顾客总数', type: 'text' },
            { key: 't2_cs5k_1w', label: '年消费5000-1万元人数', type: 'text' },
            { key: 't2_cs2w_plus', label: '年消费2万元以上人数', type: 'text' },
            { key: 't2_bigSpender', label: '特殊大消费顾客', type: 'text' },
            { key: 't2_annualAvg', label: '单人年均消费', type: 'text' },
          ],
        },
        {
          title: '门店项目与团队盘点',
          fields: [
            { key: 't2_mainProject', label: '门店主营项目品牌/核心项目', type: 'text' },
            { key: 't2_teamSize', label: '团队总人数', type: 'text' },
          ],
        },
        {
          title: '门店优劣势分析',
          fields: [
            { key: 't2_strength', label: '门店核心优势', type: 'textarea' },
            { key: 't2_weakness', label: '门店现存弱点', type: 'textarea' },
          ],
        },
        {
          title: '顾客与行业头部调研',
          fields: [
            { key: 't2_lackCustomers', label: '门店目前缺客数量', type: 'text' },
            { key: 't2_wantType', label: '想要引进的顾客类型', type: 'text' },
            { key: 't2_localTop', label: '当地美业头部门店', type: 'text' },
            { key: 't2_herStrength', label: '她的核心优势', type: 'textarea' },
            { key: 't2_herWeakness', label: '她的门店弱势', type: 'textarea' },
            { key: 't2_herProfit', label: '她的核心利润板块', type: 'textarea' },
          ],
        },
        {
          title: '全域资源盘点',
          fields: [
            { key: 't2_resFriend', label: '朋友圈优质资源（职业/行业）', type: 'textarea' },
            { key: 't2_resRelatives', label: '有生意资源的亲友（职业/行业）', type: 'textarea' },
            { key: 't2_resCore', label: '高度认可你的核心顾客（职业/行业）', type: 'textarea' },
            { key: 't2_resNearby', label: '周边3公里女性品类头部门店', type: 'text' },
            { key: 't2_resHigh', label: '身边高身份圈层人脉（职业/行业）', type: 'textarea' },
          ],
        },
        {
          title: '个人初心与未来规划',
          fields: [
            { key: 't2_futureLife', label: '10年后向往的生活状态', type: 'textarea' },
            { key: 't2_favorite', label: '最喜欢做的事', type: 'textarea' },
            { key: 't2_regret', label: '目前最遗憾的事', type: 'textarea' },
            { key: 't2_growthStory', label: '创始人关键成长故事（从小到大，结婚，入行，关键时期，转折时期所有重要经历）', type: 'textarea' },
            { key: 't2_futureStore', label: '最期待自己未来门店是什么样的，都有哪一些功能区', type: 'textarea' },
            { key: 't2_coreCommunity', label: '门店3公里内核心小区，住哪一些人群', type: 'textarea' },
            { key: 't2_communityHabit', label: '小区住户日常兴趣、生活习惯', type: 'textarea' },
            { key: 't2_learningNeed', label: '本次学习诉求', type: 'textarea' },
          ],
        },
      ],
    },
  };

  // ---------- 工具：归一化（去空白/换行，用于表头匹配） ----------
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }

  // 扁平字段列表（含所属 group 标题）
  function allFields(courseType) {
    const schema = SCHEMAS[courseType];
    if (!schema) return [];
    const out = [];
    schema.groups.forEach((g) => g.fields.forEach((f) => out.push(Object.assign({ group: g.title }, f))));
    return out;
  }

  // 字段标签/别名 -> key（按 courseType 查找）
  function fieldKeyByLabel(courseType, label) {
    const n = norm(label);
    if (!n) return null;
    const fields = allFields(courseType);
    for (const f of fields) {
      if (norm(f.label) === n) return f.key;
      if (f.aliases && f.aliases.some((a) => norm(a) === n)) return f.key;
    }
    return null;
  }

  function keyToLabel(key) {
    for (const ct of ['5980', '39800']) {
      const f = allFields(ct).find((x) => x.key === key);
      if (f) return f.label;
    }
    return key;
  }

  function blankFields(courseType) {
    const obj = {};
    allFields(courseType).forEach((f) => { obj[f.key] = ''; });
    return obj;
  }

  // ---------- 派生顶层字段（供列表 / 统计 / 搜索使用） ----------
  function normalize(student) {
    const ct = student.courseType === '39800' ? '39800' : '5980';
    const f = student.fields || {};
    const name = (f.t1_name || f.t2_name || '').toString().trim();
    let level = '';
    let dealStatus;
    let amount;
    if (ct === '5980') {
      const lv = (f.t1_level || '').toString();
      level = lv.indexOf('A类') >= 0 ? 'A' : lv.indexOf('B类') >= 0 ? 'B' : lv.indexOf('C类') >= 0 ? 'C' : '';
      const hasDeal = (f.t1_amount != null && f.t1_amount !== '') || (f.t1_dealDate != null && f.t1_dealDate !== '');
      dealStatus = hasDeal ? '已成交' : '跟进中';
      amount = Number(f.t1_amount) || 0;
    } else {
      level = '';
      dealStatus = '已成交';
      amount = 39800;
    }
    student.courseType = ct;
    student.name = name;
    student.level = level;
    student.dealStatus = dealStatus;
    student.amount = amount;
    student.wxid = (f.t1_wxid || '').toString();
    student.referrer = (f.t1_referrer || '-').toString();
    student.wechatDate = (f.t1_wechatDate || '').toString();
    student.classDate = (f.t1_classDate || '').toString();
    return student;
  }

  // 由 courseType + 部分字段 创建一个待入库记录（已 normalize）
  function create(courseType, partialFields) {
    const fields = blankFields(courseType);
    Object.keys(partialFields || {}).forEach((k) => { if (k in fields) fields[k] = partialFields[k]; });
    return normalize({ courseType, fields });
  }

  // ---------- 存储 ----------
  let cache = null;

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function seed() {
    const list = [];
    // 5980 示例
    list.push(normalize({
      courseType: '5980',
      fields: {
        t1_seq: '1', t1_wechatDate: '2023-05-12', t1_wxid: 'zhangmeilin_888', t1_name: '张美琳',
        t1_comm1: '主动咨询，门店客流下滑，寻求拓客方案', t1_comm2: '发送门店案例视频，邀约到店',
        t1_level: 'A类客户（高意向）', t1_noreason: '', t1_dealDate: '2023-06-01', t1_amount: 5980, t1_classDate: '2023-07-10',
        t1_upgrade_time: '2024-03-15', t1_upgrade_plan: '升级 39800 系统课，搭建门店 SOP', t1_upgrade_tutor: '李娜', t1_referrer: '李芳',
      },
    }));
    list.push(normalize({
      courseType: '5980',
      fields: {
        t1_seq: '2', t1_wechatDate: '2024-01-20', t1_wxid: 'wangyq_beauty', t1_name: '王雅琴',
        t1_comm1: '想提升门店业绩', t1_comm2: '参观同行动线，发好评视频',
        t1_level: 'B类客户（认可但犹豫）', t1_noreason: '对价格敏感', t1_dealDate: '2024-02-10', t1_amount: 5980, t1_classDate: '2024-03-05',
        t1_upgrade_time: '', t1_upgrade_plan: '', t1_upgrade_tutor: '', t1_referrer: '-',
      },
    }));
    list.push(normalize({
      courseType: '5980',
      fields: {
        t1_seq: '3', t1_wechatDate: '2024-04-01', t1_wxid: 'limeihua88', t1_name: '李美华',
        t1_comm1: '抖音来的新客，对系统课有兴趣', t1_comm2: '发送系统课大纲',
        t1_level: 'C类客户（观望）', t1_noreason: '还在对比', t1_dealDate: '', t1_amount: '', t1_classDate: '2024-05-15',
        t1_upgrade_time: '', t1_upgrade_plan: '', t1_upgrade_tutor: '', t1_referrer: '王雅琴',
      },
    }));
    // 39800 示例
    list.push(normalize({
      courseType: '39800',
      fields: {
        t2_name: '赵晓彤',
        t2_perf2024: '¥320万', t2_profit2024: '¥96万', t2_perf2025: '¥360万', t2_profit2025: '¥112万', t2_perf2026: '¥400万', t2_profit2026: '¥128万',
        t2_totalCustomers: '512', t2_visit2025: '380', t2_visit2026: '296', t2_cs5k_1w: '210', t2_cs2w_plus: '64', t2_bigSpender: '12（年消费5万+）', t2_annualAvg: '¥7200',
        t2_mainProject: '皮肤管理 / 抗衰', t2_teamSize: '14',
        t2_strength: '品牌定位清晰，营销能力强', t2_weakness: '团队执行力待加强',
        t2_lackCustomers: '约 80 人', t2_wantType: '高净值宝妈', t2_localTop: 'XX美学', t2_herStrength: '服务细节到位', t2_herWeakness: '拓客模型未跑通', t2_herProfit: '会员卡项',
        t2_resFriend: '医生 2 / 律师 1', t2_resRelatives: '建材老板 1', t2_resCore: '美业协会会长', t2_resNearby: '高端瑜伽馆', t2_resHigh: '商会副会长',
        t2_futureLife: '有第二家分店，时间自由', t2_favorite: '旅行', t2_regret: '没早做品牌', t2_growthStory: '从美容师做到主理人', t2_futureStore: '科技感+自然疗愈功能区', t2_coreCommunity: '翡翠湾 / 中央公园', t2_communityHabit: '晨练、亲子', t2_learningNeed: '门店系统化运营',
      },
    }));
    list.push(normalize({
      courseType: '39800',
      fields: {
        t2_name: '周敏',
        t2_perf2024: '¥260万', t2_profit2024: '¥78万', t2_perf2025: '¥300万', t2_profit2025: '¥92万', t2_perf2026: '¥330万', t2_profit2026: '¥102万',
        t2_totalCustomers: '408', t2_visit2025: '300', t2_visit2026: '240', t2_cs5k_1w: '160', t2_cs2w_plus: '52', t2_bigSpender: '8', t2_annualAvg: '¥6500',
        t2_mainProject: '皮肤管理 / 美甲美睫', t2_teamSize: '10',
        t2_strength: '服务细节到位，客单价高', t2_weakness: '线上引流弱',
        t2_lackCustomers: '约 60 人', t2_wantType: '白领女性', t2_localTop: 'XX名媛', t2_herStrength: '老客复购高', t2_herWeakness: '新客少', t2_herProfit: '套盒',
        t2_resFriend: '幼师 3', t2_resRelatives: '餐饮老板 1', t2_resCore: '老客 KOL', t2_resNearby: '高端女装店', t2_resHigh: '妇联成员',
        t2_futureLife: '稳定盈利、团队自治', t2_favorite: '插花', t2_regret: '没早做私域', t2_growthStory: '夫妻店做起', t2_futureStore: '自然系疗愈空间', t2_coreCommunity: '滨江壹号', t2_communityHabit: '下午茶、阅读', t2_learningNeed: '私域裂变',
      },
    }));
    // 回填 id 与日期
    list.forEach((s, i) => { s.id = i + 1; s.createdAt = today(); s.updatedAt = today(); });
    return list;
  }

  function load() {
    if (cache) return cache;
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try { cache = JSON.parse(raw); } catch (e) { cache = null; }
    }
    if (!cache || !Array.isArray(cache) || cache.length === 0) {
      cache = seed();
      save();
    }
    return cache;
  }

  function save() { localStorage.setItem(KEY, JSON.stringify(cache)); }

  function nextId() {
    const list = load();
    return list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0) + 1;
  }

  function getAll() { return load().slice(); }

  function getById(id) {
    return load().find((s) => Number(s.id) === Number(id)) || null;
  }

  function add(student) {
    const list = load();
    normalize(student);
    student.id = nextId();
    student.createdAt = today();
    student.updatedAt = today();
    list.unshift(student);
    save();
    return student;
  }

  function update(id, patch) {
    const list = load();
    const idx = list.findIndex((s) => Number(s.id) === Number(id));
    if (idx >= 0) {
      const merged = Object.assign({}, list[idx], patch);
      if (patch.fields) merged.fields = Object.assign({}, list[idx].fields, patch.fields);
      normalize(merged);
      merged.updatedAt = today();
      list[idx] = merged;
      save();
      return list[idx];
    }
    return null;
  }

  function remove(id) {
    const list = load();
    const idx = list.findIndex((s) => Number(s.id) === Number(id));
    if (idx >= 0) { list.splice(idx, 1); save(); return true; }
    return false;
  }

  function removeMany(ids) {
    const list = load();
    const set = new Set(ids.map((i) => Number(i)));
    const before = list.length;
    cache = list.filter((s) => !set.has(Number(s.id)));
    save();
    return before - cache.length;
  }

  function replaceAll(list) {
    cache = list.map((s) => normalize(Object.assign({}, s)));
    save();
  }

  function reset() { cache = seed(); save(); return cache; }

  // 升单：5980 -> 39800（转换为系统课档案，姓名带入，其余字段留空）
  function upgradeTo39800(id) {
    const s = getById(id);
    if (!s) return null;
    const name = s.name || (s.fields && (s.fields.t1_name || ''));
    const upgraded = create('39800', { t2_name: name });
    upgraded.id = s.id;
    upgraded.createdAt = s.createdAt || today();
    upgraded.updatedAt = today();
    const list = load();
    const idx = list.findIndex((x) => Number(x.id) === Number(id));
    if (idx >= 0) { list[idx] = upgraded; save(); }
    return upgraded;
  }

  function stats() {
    const list = load();
    const total = list.length;
    const a = list.filter((s) => s.level === 'A').length;
    const b = list.filter((s) => s.level === 'B').length;
    const c = list.filter((s) => s.level === 'C').length;
    const closed = list.filter((s) => s.dealStatus === '已成交').length;
    const following = list.filter((s) => s.dealStatus === '跟进中').length;
    const c5980 = list.filter((s) => s.courseType === '5980').length;
    const c39800 = list.filter((s) => s.courseType === '39800').length;
    return { total, a, b, c, closed, following, c5980, c39800 };
  }

  // ============================================================
  // 每日跟进日志（dailyLogs）— 关联学员，用于跟进日历
  // 结构: { id, studentId, date(YYYY-MM-DD), type, content, createdAt, updatedAt }
  // ============================================================
  const LOGS_KEY = 'rose_life_daily_logs_v1';
  let logCache = null;

  function nowTs() { return Date.now(); }
  function fmtDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadLogs() {
    if (logCache) return logCache;
    const raw = localStorage.getItem(LOGS_KEY);
    if (raw) {
      try { logCache = JSON.parse(raw); } catch (e) { logCache = null; }
    }
    if (!logCache || !Array.isArray(logCache) || logCache.length === 0) {
      logCache = seedLogs();
      saveLogs();
    }
    return logCache;
  }

  function saveLogs() { localStorage.setItem(LOGS_KEY, JSON.stringify(logCache)); }

  function nextLogId() {
    const list = loadLogs();
    return list.reduce((m, l) => Math.max(m, Number(l.id) || 0), 0) + 1;
  }

  function getLogsByStudent(studentId) {
    return loadLogs().filter((l) => Number(l.studentId) === Number(studentId));
  }

  function getLogsByDate(studentId, date) {
    return getLogsByStudent(studentId)
      .filter((l) => l.date === date)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }

  // 返回 date(YYYY-MM-DD) -> [logs]，仅含该年月的记录
  function getLogsInMonth(studentId, year, month) {
    const map = {};
    getLogsByStudent(studentId).forEach((l) => {
      const d = new Date(l.date);
      if (d.getFullYear() === year && (d.getMonth() + 1) === month) {
        (map[l.date] = map[l.date] || []).push(l);
      }
    });
    return map;
  }

  function addLog(studentId, partial) {
    const list = loadLogs();
    const log = Object.assign({
      id: nextLogId(),
      studentId: Number(studentId),
      date: today(),
      type: '微信沟通',
      content: '',
      createdAt: nowTs(),
      updatedAt: nowTs(),
    }, partial);
    log.studentId = Number(studentId);
    list.push(log);
    saveLogs();
    return log;
  }

  function updateLog(id, patch) {
    const list = loadLogs();
    const idx = list.findIndex((l) => Number(l.id) === Number(id));
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], patch, { updatedAt: nowTs() });
      saveLogs();
      return list[idx];
    }
    return null;
  }

  function removeLog(id) {
    const list = loadLogs();
    const idx = list.findIndex((l) => Number(l.id) === Number(id));
    if (idx >= 0) { list.splice(idx, 1); saveLogs(); return true; }
    return false;
  }

  // 统计：本月有跟进的天数 + 从今天往前连续跟进天数
  function logStats(studentId) {
    const list = getLogsByStudent(studentId);
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const monthDates = new Set();
    list.forEach((l) => {
      const d = new Date(l.date);
      if (d.getFullYear() === y && (d.getMonth() + 1) === m) monthDates.add(l.date);
    });
    const monthCount = monthDates.size;
    const dateSet = new Set(list.map((l) => l.date));
    let streak = 0;
    const cursor = new Date();
    while (dateSet.has(fmtDate(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return { monthCount, streak };
  }

  function seedLogs() {
    const logs = [];
    let id = 1;
    // 张美琳（id:1）2026年8月 跟进示例
    const zhang = [
      ['2026-08-03', '微信沟通', '主动询问门店近期客流情况，发送拓客方案案例'],
      ['2026-08-05', '电话沟通', '沟通价格顾虑，约周末到店体验'],
      ['2026-08-07', '微信沟通', '主动询问门店近期客流情况，客户反馈周末到店率有所下滑，约定下周二发送拓客方案案例。'],
      ['2026-08-10', '到店接待', '到店体验，演示门店 SOP 系统的落地路径'],
      ['2026-08-12', '微信沟通', '发送系统课资料，客户表示认可'],
      ['2026-08-14', '电话沟通', '确认升单意向，安排助教对接'],
      ['2026-08-17', '微信沟通', '发送学员案例，答疑解惑'],
      ['2026-08-19', '到店接待', '二次到店，确定升单方案'],
      ['2026-08-21', '微信沟通', '跟进升单进度，客户无异议'],
      ['2026-08-24', '微信沟通', '确认 39800 系统课报名'],
      ['2026-08-26', '电话沟通', '对接开课时间，确认排期'],
      ['2026-08-28', '微信沟通', '发送课前准备清单'],
    ];
    zhang.forEach(([date, type, content]) => {
      logs.push({ id: id++, studentId: 1, date, type, content, createdAt: nowTs(), updatedAt: nowTs() });
    });
    return logs;
  }

  return {
    SCHEMAS, KEY,
    getSchema: (ct) => SCHEMAS[ct],
    allFields, fieldKeyByLabel, keyToLabel, blankFields, normalize, create,
    getAll, getById, add, update, remove, removeMany, replaceAll, reset, upgradeTo39800, stats,
    // 每日跟进日志
    addLog, updateLog, removeLog, getLogsByStudent, getLogsByDate, getLogsInMonth, logStats,
  };
})();
