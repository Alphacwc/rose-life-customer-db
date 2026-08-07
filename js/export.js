/* ============================================================
 * export.js — 导出当前列表 / 全部为 .xlsx
 * 全局对象：ExportUtil
 * 依赖 SheetJS（XLSX）
 * ============================================================ */
const ExportUtil = (function () {
  function toRows(list) {
    return list.map((s) => ({
      '姓名': s.name || '',
      '手机号': s.phone || '',
      '微信号': s.wxid || '',
      '城市': s.city || '',
      '性别': s.gender || '',
      '生日': s.birthday || '',
      '课程类型': (s.courseType || '') + ' 课程',
      '顾客等级': (s.level || '') + '类',
      '成交状态': s.dealStatus || '',
      '来源': s.source || '',
      '成交金额': s.amount || 0,
      '归属销售': s.owner || '',
      '标签': s.tags || '',
      '老带新': s.referrer || '',
      '备注': s.remark || '',
      '加微信时间': s.wechatDate || '',
      '上课时间': s.classDate || '',
    }));
  }

  function download(list, filename) {
    if (typeof XLSX === 'undefined') { Toast.show('解析库未加载，无法导出（需联网）', 'error'); return; }
    if (!list || list.length === 0) { Toast.show('没有可导出的数据', 'error'); return; }
    const ws = XLSX.utils.json_to_sheet(toRows(list));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '学员档案');
    XLSX.writeFile(wb, filename);
    Toast.show('已导出 ' + list.length + ' 名学员', 'success');
  }

  function exportCurrent() {
    const list = ListPage.getFiltered();
    download(list, '玫瑰人生_学员档案_' + dateStr() + '.xlsx');
  }

  function exportAll() {
    download(DB.getAll(), '玫瑰人生_学员档案_全部_' + dateStr() + '.xlsx');
  }

  function dateStr() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  }

  return { exportCurrent, exportAll };
})();
