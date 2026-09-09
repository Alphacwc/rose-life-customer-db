/* ============================================================
 * export.js — 导出当前列表 / 全部为 .xlsx
 * 全局对象：ExportUtil
 * 依赖 SheetJS（XLSX）
 * ============================================================ */
const ExportUtil = (function () {
  // 汇总表（一行一名学员，便于快速浏览）
  function summaryRows(list) {
    return list.map((s) => ({
      '姓名': s.name || '',
      '微信号': s.wxid || '',
      '课程类型': (s.courseType || '') + ' 课程',
      '顾客等级': s.level ? (s.level + '类') : '',
      '成交状态': s.dealStatus || '',
      '成交金额': s.amount || 0,
      '加微信时间': s.wechatDate || '',
      '上课时间': s.classDate || '',
      '老带新': s.referrer && s.referrer !== '-' ? s.referrer : '',
      '可见模块数': DB.visibleModuleIds(s).length,
      '更新时间': s.updatedAt || '',
    }));
  }

  /**
   * 每个模块导出为一张工作表，二级表头（第1行分组 / 第2行 Excel 原字段）
   * 仅导出该模块权限范围内的学员（m5~m7 只含 39800 学员）
   */
  function buildModuleSheet(wb, modId, list) {
    const mod = DB.getModule(modId);
    const fields = DB.allModuleFields(modId);
    const rows = list.filter((s) => DB.visibleModuleIds(s).indexOf(modId) >= 0);
    if (rows.length === 0) return 0;

    const aoa = [fields.map((f) => f.group), fields.map((f) => f.label)];
    rows.forEach((s) => {
      aoa.push(fields.map((f) => {
        const v = (s.fields || {})[f.key];
        return v == null ? '' : v;
      }));
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = fields.map((f) => ({ wch: Math.min(30, Math.max(10, String(f.label).length + 4)) }));
    for (let c = 0; c < fields.length; c++) {
      const g = ws[XLSX.utils.encode_cell({ r: 0, c })];
      if (g) g.s = { font: { bold: true, color: { rgb: '6B1F2A' }, sz: 10 }, fill: { fgColor: { rgb: 'F5EDEE' } }, alignment: { horizontal: 'center', vertical: 'center' } };
      const h = ws[XLSX.utils.encode_cell({ r: 1, c })];
      if (h) h.s = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '6B1F2A' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    }
    XLSX.utils.book_append_sheet(wb, ws, mod.sheet.slice(0, 31));
    return rows.length;
  }

  function download(list, filename) {
    if (typeof XLSX === 'undefined') { Toast.show('解析库未加载，无法导出（需联网）', 'error'); return; }
    if (!list || list.length === 0) { Toast.show('没有可导出的数据', 'error'); return; }
    const wb = XLSX.utils.book_new();

    // 汇总表
    const wsSum = XLSX.utils.json_to_sheet(summaryRows(list));
    wsSum['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsSum, '学员汇总');

    // 7 个模块表
    let sheetCount = 0;
    DB.moduleIds().forEach((mid) => { if (buildModuleSheet(wb, mid, list) > 0) sheetCount++; });

    XLSX.writeFile(wb, filename);
    Toast.show('已导出 ' + list.length + ' 名学员 · ' + sheetCount + ' 个模块工作表', 'success');
  }

  /**
   * 导出（列表页「导出」按钮）：
   * - 列表中有勾选的学员 → 只导出勾选的（跨页累积）
   * - 没有勾选 → 询问后仍可导出「当前筛选」的全部（保留一键备份能力）
   */
  function exportCurrent() {
    const sel = ListPage.getSelectedStudents();
    if (sel && sel.length) {
      download(sel, '玫瑰人生_学员档案_已选' + sel.length + '名_' + dateStr() + '.xlsx');
      return;
    }
    const all = ListPage.getFiltered();
    if (!all || all.length === 0) { Toast.show('没有可导出的数据', 'error'); return; }
    if (confirm('未勾选任何学员。\n是否导出当前列表的全部 ' + all.length + ' 名学员？')) {
      download(all, '玫瑰人生_学员档案_全部_' + dateStr() + '.xlsx');
    }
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
