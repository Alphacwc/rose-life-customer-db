/* ============================================================
 * data.js — 数据层
 * 负责 localStorage 读写、字段定义、示例数据、增删改查
 * 全局对象：DB
 * ============================================================ */
const DB = (function () {
  const KEY = 'rose_life_students_v1';

  // 字段中文标签（用于表格、表单、导入导出映射）
  const FIELD_LABELS = {
    name: '姓名',
    phone: '手机号',
    wxid: '微信号',
    city: '城市',
    gender: '性别',
    birthday: '生日',
    courseType: '课程类型',
    level: '顾客等级',
    dealStatus: '成交状态',
    source: '来源',
    amount: '成交金额',
    owner: '归属销售',
    tags: '标签',
    referrer: '老带新',
    remark: '备注',
    wechatDate: '加微信时间',
    classDate: '上课时间',
  };

  // 反向映射：中文表头 -> 字段名（用于 Excel 导入解析）
  const HEADER_MAP = {
    '姓名': 'name', '名字': 'name',
    '手机号': 'phone', '电话': 'phone', '手机号码': 'phone',
    '微信号': 'wxid', '微信': 'wxid', 'wx': 'wxid',
    '城市': 'city', '地区': 'city',
    '性别': 'gender',
    '生日': 'birthday', '出生日期': 'birthday',
    '课程类型': 'courseType', '课程': 'courseType', '课程等级': 'courseType',
    '顾客等级': 'level', '客户等级': 'level', '等级': 'level',
    '成交状态': 'dealStatus', '状态': 'dealStatus',
    '来源': 'source', '客户来源': 'source',
    '成交金额': 'amount', '金额': 'amount', '消费金额': 'amount',
    '归属销售': 'owner', '销售': 'owner', '顾问': 'owner',
    '标签': 'tags', '客户标签': 'tags',
    '老带新': 'referrer', '推荐人': 'referrer',
    '备注': 'remark', '备注信息': 'remark',
    '加微信时间': 'wechatDate', '添加微信': 'wechatDate',
    '上课时间': 'classDate', '上课日期': 'classDate',
    // 39800 系统课专属画像字段
    '业绩2024': 'perf2024', '2024业绩': 'perf2024',
    '业绩2025': 'perf2025', '2025业绩': 'perf2025',
    '客户数': 'customers', '客户数量': 'customers',
    '团队人数': 'team', '团队规模': 'team',
    '核心优势': 'advantage', '优势': 'advantage',
  };

  let cache = null;

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function seed() {
    return [
      {
        id: 1, name: '张美琳', phone: '13800001234', wxid: 'zhangmeilin_888', city: '杭州', gender: '女', birthday: '1989-03-12',
        courseType: '39800', level: 'A', dealStatus: '已成交', source: '老带新', amount: 39800, owner: '李娜', tags: '高意向,复购', referrer: '李芳',
        remark: '门店客流下滑，寻求拓客方案', wechatDate: '2023-05-12', classDate: '2024-09-15', upgraded: true,
        profile39800: { perf2024: '¥180万', perf2025: '¥210万', customers: 326, team: 8, advantage: '技术手法口碑好，老客复购率高' },
        createdAt: '2023-05-12', updatedAt: '2024-09-15'
      },
      {
        id: 2, name: '王雅琴', phone: '13900002345', wxid: 'wangyq_beauty', city: '广州', gender: '女', birthday: '1992-07-08',
        courseType: '5980', level: 'A', dealStatus: '已成交', source: '朋友圈', amount: 5980, owner: '陈强', tags: '门店主理人', referrer: '-',
        remark: '想提升门店业绩', wechatDate: '2024-01-20', classDate: '2024-03-05', upgraded: false,
        createdAt: '2024-01-20', updatedAt: '2024-03-05'
      },
      {
        id: 3, name: '李美华', phone: '13700003456', wxid: 'limeihua88', city: '北京', gender: '女', birthday: '1987-11-22',
        courseType: '5980', level: 'B', dealStatus: '跟进中', source: '抖音', amount: 5980, owner: '陈强', tags: '', referrer: '王雅琴',
        remark: '对价格较敏感', wechatDate: '2024-04-01', classDate: '2024-05-15', upgraded: false,
        createdAt: '2024-04-01', updatedAt: '2024-05-15'
      },
      {
        id: 4, name: '赵晓彤', phone: '13600004567', wxid: 'zhaoxiaotong', city: '深圳', gender: '女', birthday: '1995-02-14',
        courseType: '39800', level: 'A', dealStatus: '已成交', source: '转介绍', amount: 39800, owner: '李娜', tags: '连锁品牌', referrer: '张美琳',
        remark: '计划开第二家分店', wechatDate: '2024-06-15', classDate: '2024-08-01', upgraded: true,
        profile39800: { perf2024: '¥320万', perf2025: '¥360万', customers: 512, team: 14, advantage: '品牌定位清晰，营销能力强' },
        createdAt: '2024-06-15', updatedAt: '2024-08-01'
      },
      {
        id: 5, name: '孙倩', phone: '13500005678', wxid: 'sunqian_2024', city: '成都', gender: '女', birthday: '1990-09-30',
        courseType: '5980', level: 'C', dealStatus: '跟进中', source: '美团', amount: 5980, owner: '王磊', tags: '', referrer: '-',
        remark: '新店刚开业', wechatDate: '2024-07-01', classDate: '2024-08-10', upgraded: false,
        createdAt: '2024-07-01', updatedAt: '2024-08-10'
      },
      {
        id: 6, name: '周敏', phone: '13400006789', wxid: 'zhoumin_spa', city: '上海', gender: '女', birthday: '1988-06-18',
        courseType: '39800', level: 'A', dealStatus: '已成交', source: '老带新', amount: 39800, owner: '李娜', tags: '高净值', referrer: '赵晓彤',
        remark: '注重服务体验', wechatDate: '2024-08-12', classDate: '2024-10-01', upgraded: true,
        profile39800: { perf2024: '¥260万', perf2025: '¥300万', customers: 408, team: 10, advantage: '服务细节到位，客单价高' },
        createdAt: '2024-08-12', updatedAt: '2024-10-01'
      },
      {
        id: 7, name: '吴婷', phone: '13300007890', wxid: 'wuting_beauty', city: '武汉', gender: '女', birthday: '1993-12-05',
        courseType: '5980', level: 'B', dealStatus: '已成交', source: '小红书', amount: 5980, owner: '王磊', tags: '', referrer: '孙倩',
        remark: '想学习新媒体引流', wechatDate: '2024-09-20', classDate: '2024-11-02', upgraded: false,
        createdAt: '2024-09-20', updatedAt: '2024-11-02'
      },
      {
        id: 8, name: '郑雪', phone: '13200008901', wxid: 'zhengxue_xx', city: '南京', gender: '女', birthday: '1991-04-25',
        courseType: '5980', level: 'A', dealStatus: '跟进中', source: '线下活动', amount: 5980, owner: '陈强', tags: '活跃', referrer: '-',
        remark: '对系统课有兴趣，待跟进', wechatDate: '2024-10-10', classDate: '2024-12-01', upgraded: false,
        createdAt: '2024-10-10', updatedAt: '2024-12-01'
      },
    ];
  }

  function load() {
    if (cache) return cache;
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        cache = JSON.parse(raw);
      } catch (e) {
        cache = null;
      }
    }
    if (!cache || !Array.isArray(cache) || cache.length === 0) {
      cache = seed();
      save();
    }
    return cache;
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(cache));
  }

  function nextId() {
    const list = load();
    return list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0) + 1;
  }

  function getAll() {
    return load().slice();
  }

  function getById(id) {
    return load().find((s) => Number(s.id) === Number(id)) || null;
  }

  function add(student) {
    const list = load();
    student.id = nextId();
    student.createdAt = today();
    student.updatedAt = today();
    if (!student.tags) student.tags = '';
    list.unshift(student);
    save();
    return student;
  }

  function update(id, patch) {
    const list = load();
    const idx = list.findIndex((s) => Number(s.id) === Number(id));
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], patch, { updatedAt: today() });
      save();
      return list[idx];
    }
    return null;
  }

  function remove(id) {
    const list = load();
    const idx = list.findIndex((s) => Number(s.id) === Number(id));
    if (idx >= 0) {
      list.splice(idx, 1);
      save();
      return true;
    }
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
    cache = list;
    save();
  }

  function reset() {
    cache = seed();
    save();
    return cache;
  }

  // 统计信息（用于列表页卡片）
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

  return {
    FIELD_LABELS, HEADER_MAP,
    getAll, getById, add, update, remove, removeMany, replaceAll, reset, stats,
  };
})();
