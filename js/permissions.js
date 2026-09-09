/* ============================================================
 * permissions.js — 权限管理页（仅管理员可见）
 * 列出全部账号，将员工提升/降级为 销售 / 管理员 / 其他账号(只读)
 * 全局对象：PermissionsPage
 * ============================================================ */
const PermissionsPage = (function () {
  const ROLE_TEXT = { admin: '管理员', sales: '销售', viewer: '其他账号(只读)' };

  async function render() {
    const root = document.getElementById('content-permissions');
    if (!root) return;

    // 安全兜底：非管理员直接拦截
    if (Auth.role() !== 'admin') {
      root.innerHTML =
        '<div class="page-header"><h1>权限管理</h1></div>' +
        '<div class="page-body"><div class="detail-card"><p>仅管理员可访问此页面。</p></div></div>';
      return;
    }

    root.innerHTML =
      '<div class="page-header"><h1>权限管理</h1>' +
      '<div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="detail-card">' +
          '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">说明：新注册账号默认为「其他账号(只读)」。在此将员工提升为「销售」或「管理员」。首个注册的账号已自动成为管理员。</p>' +
          '<div id="perm-list">加载中…</div>' +
        '</div>' +
      '</div>';

    let res;
    try { res = await Cloud.call('user_list', {}); }
    catch (e) { res = { ok: false, error: '网络错误，请确认已部署后端 /api' }; }

    const box = root.querySelector('#perm-list');
    if (!res || !res.ok) {
      box.innerHTML = '<p style="color:#c0392b">加载失败：' + ((res && res.error) || '') + '</p>';
      return;
    }
    const list = res.list || [];
    if (!list.length) { box.innerHTML = '<p>暂无账号。</p>'; return; }

    const adminCount = list.filter((u) => u.role === 'admin').length;
    box.innerHTML =
      '<div class="perm-table">' + list.map((u) => {
        const cur = u.role;
        const opts = ['admin', 'sales', 'viewer'].map((r) =>
          '<option value="' + r + '"' + (r === cur ? ' selected' : '') + '>' + ROLE_TEXT[r] + '</option>'
        ).join('');
        const isSelf = ('local:' + Auth.username()) === u.openid;
        const isWechat = (u.openid || '').indexOf('local:') !== 0;
        const dn = u.displayName || '';
        const nameHtml =
          '<div class="perm-displayname">' + (dn || '(未填姓名)') + '</div>' +
          '<div class="perm-username">' + (u.username || u.openid) +
            (isSelf ? ' <span class="perm-self">（我）</span>' : '') +
            (isWechat ? ' <span class="perm-self">微信</span>' : '') + '</div>';
        const delDisabled = (isSelf || (cur === 'admin' && adminCount <= 1)) ? 'disabled' : '';
        const delTip = isSelf ? '不能注销当前登录账号' : (cur === 'admin' && adminCount <= 1 ? '不能注销最后一个管理员' : '注销后该账号不可恢复');
        return '<div class="perm-row" data-openid="' + u.openid + '" data-role="' + cur + '">' +
                 '<div class="perm-name">' + nameHtml + '</div>' +
                 '<select class="form-input perm-select" style="max-width:150px">' + opts + '</select>' +
                 '<button class="btn btn-outline btn-sm perm-rename">改姓名</button>' +
                 '<button class="btn btn-primary btn-sm perm-save">保存角色</button>' +
                 '<button class="btn btn-danger btn-sm perm-del" ' + delDisabled + ' title="' + delTip + '">注销</button>' +
               '</div>';
      }).join('') + '</div>';

    box.querySelectorAll('.perm-row').forEach((row) => {
      const openid = row.dataset.openid;
      const sel = row.querySelector('.perm-select');
      const saveBtn = row.querySelector('.perm-save');
      const renameBtn = row.querySelector('.perm-rename');
      const delBtn = row.querySelector('.perm-del');

      saveBtn.addEventListener('click', async () => {
        const role = sel.value;
        saveBtn.disabled = true; saveBtn.textContent = '保存中…';
        let r;
        try { r = await Cloud.call('user_setRole', { targetOpenid: openid, role }); }
        catch (e) { r = { ok: false, error: '网络错误' }; }
        saveBtn.disabled = false; saveBtn.textContent = '保存角色';
        if (r && r.ok) Toast.show('已更新为「' + ROLE_TEXT[role] + '」', 'success');
        else Toast.show((r && r.error) || '保存失败', 'error');
      });

      renameBtn.addEventListener('click', async () => {
        const dnEl = row.querySelector('.perm-displayname');
        const curName = (dnEl.textContent || '').replace('(未填姓名)', '');
        const newName = prompt('修改该账号的真实姓名：', curName);
        if (newName === null) return;
        if (!newName.trim()) { Toast.show('姓名不能为空', 'error'); return; }
        renameBtn.disabled = true; renameBtn.textContent = '保存中…';
        let r;
        try { r = await Cloud.call('user_setName', { targetOpenid: openid, display_name: newName.trim() }); }
        catch (e) { r = { ok: false, error: '网络错误' }; }
        renameBtn.disabled = false; renameBtn.textContent = '改姓名';
        if (r && r.ok) { dnEl.textContent = newName.trim(); Toast.show('已更新姓名', 'success'); }
        else Toast.show((r && r.error) || '保存失败', 'error');
      });

      if (delBtn && !delBtn.disabled) {
        delBtn.addEventListener('click', async () => {
          if (!confirm('确定注销该账号吗？\n注销后该账号将无法登录，此操作不可恢复。')) return;
          delBtn.disabled = true; delBtn.textContent = '注销中…';
          let r;
          try { r = await Cloud.call('user_delete', { targetOpenid: openid }); }
          catch (e) { r = { ok: false, error: '网络错误' }; }
          delBtn.disabled = false; delBtn.textContent = '注销';
          if (r && r.ok) { row.remove(); Toast.show('已注销账号', 'success'); }
          else Toast.show((r && r.error) || '注销失败', 'error');
        });
      }
    });
  }

  // 注册到路由
  if (typeof Router !== 'undefined' && Router.register) Router.register('permissions', render);

  return { render };
})();
