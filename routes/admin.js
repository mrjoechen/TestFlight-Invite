const express = require('express');
const fs = require('fs');
const path = require('path');
const rateLimit = require('express-rate-limit');
const {
  getAllInvites,
  getInvitesByStatus,
  getInviteById,
  updateStatus,
  updateAfterApiCall,
  getStats,
  deleteInvite,
  getSetting,
  setSetting,
} = require('../db');
const { inviteTester, removeTesterFromGroup } = require('../appstore');

module.exports = function makeAdminRouter(adminPath) {
  const router = express.Router();

  function requireAuth(req, res, next) {
    if (req.session && req.session.isAdmin) return next();
    if (req.headers.accept?.includes('application/json')) {
      return res.status(401).json({ ok: false, message: '未登录' });
    }
    return res.redirect(adminPath + '/login');
  }

  // Serve HTML with injected ADMIN_PATH config
  function serveAdminHtml(htmlFile, res) {
    const filePath = path.join(__dirname, '..', 'views', htmlFile);
    const html = fs.readFileSync(filePath, 'utf8');
    const injected = html.replace(
      '</head>',
      `<script>window.ADMIN_PATH='${adminPath}';</script>\n</head>`
    );
    res.send(injected);
  }

  // ── Pages ────────────────────────────────────────────────────────────────
  router.get(adminPath + '/login', (req, res) => {
    serveAdminHtml('admin-login.html', res);
  });

  router.get(adminPath, requireAuth, (req, res) => {
    serveAdminHtml('admin.html', res);
  });

  // ── Auth ─────────────────────────────────────────────────────────────────
  // Brute-force protection: 5 attempts per 15 min per IP
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, message: '登录尝试过于频繁，请 15 分钟后再试' },
  });

  router.post(adminPath + '/login', loginLimiter, (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) {
      req.session.isAdmin = true;
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, message: '密码错误' });
  });

  router.post(adminPath + '/logout', (req, res) => {
    req.session.destroy();
    res.json({ ok: true });
  });

  // ── Invites ──────────────────────────────────────────────────────────────
  router.get(adminPath + '/api/invites', requireAuth, (req, res) => {
    const { status } = req.query;
    const invites = status ? getInvitesByStatus.all(status) : getAllInvites.all();
    const stats = getStats.all();
    res.json({ ok: true, invites, stats });
  });

  router.put(adminPath + '/api/invites/:id/status', requireAuth, (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    if (!['pending', 'invited', 'rejected', 'failed', 'removed'].includes(status)) {
      return res.status(400).json({ ok: false, message: '无效的状态' });
    }
    updateStatus.run(status, id);
    res.json({ ok: true });
  });

  // Approve (for pending) or retry (for failed) — calls App Store Connect API
  router.post(adminPath + '/api/invites/:id/approve', requireAuth, async (req, res) => {
    const invite = getInviteById.get(Number(req.params.id));
    if (!invite) return res.status(404).json({ ok: false, message: '未找到记录' });

    try {
      const displayName = (invite.nickname || invite.first_name || '').trim() || undefined;
      const { testerId } = await inviteTester(invite.email, displayName, invite.last_name || undefined);
      updateAfterApiCall.run('invited', testerId, '', req.params.id);
      res.json({ ok: true, message: '邀请已发送' });
    } catch (err) {
      const errorMsg = err.message || JSON.stringify(err);
      updateAfterApiCall.run('failed', '', errorMsg, req.params.id);
      res.status(500).json({ ok: false, message: errorMsg });
    }
  });

  // Delete record — also removes from TestFlight group if applicable
  router.delete(adminPath + '/api/invites/:id', requireAuth, async (req, res) => {
    const invite = getInviteById.get(Number(req.params.id));
    if (!invite) return res.status(404).json({ ok: false, message: '未找到记录' });

    // If tester was added to group, remove them first
    if (invite.api_tester_id && invite.status === 'invited') {
      try {
        await removeTesterFromGroup(invite.api_tester_id);
      } catch (e) {
        console.error('Failed to remove from TestFlight group:', e.message);
        // Continue with DB deletion even if API call fails
      }
    }

    deleteInvite.run(req.params.id);
    res.json({ ok: true });
  });

  // Export CSV
  router.get(adminPath + '/api/export', requireAuth, (req, res) => {
    const invites = getAllInvites.all();
    const header = 'ID,Email,昵称,状态,API Tester ID,错误信息,创建时间,更新时间\n';
    // Sanitize fields that could contain formula injection (=, +, -, @, tab, CR)
    const csvEsc = (v) => {
      const s = String(v == null ? '' : v).replace(/"/g, '""');
      return /^[=+\-@\t\r]/.test(s) ? `\t${s}` : s;
    };
    const rows = invites
      .map((i) =>
        `${i.id},"${csvEsc(i.email)}","${csvEsc(i.nickname)}","${csvEsc(i.status)}","${csvEsc(i.api_tester_id)}","${csvEsc(i.error_message)}","${csvEsc(i.created_at)}","${csvEsc(i.updated_at)}"`
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=testflight-invites.csv');
    res.send('\ufeff' + header + rows);
  });

  // ── Settings ─────────────────────────────────────────────────────────────
  router.get(adminPath + '/api/settings', requireAuth, (req, res) => {
    const row = getSetting.get('auto_approve');
    res.json({ ok: true, autoApprove: row?.value === 'true' });
  });

  router.put(adminPath + '/api/settings', requireAuth, (req, res) => {
    const { autoApprove } = req.body;
    if (typeof autoApprove !== 'boolean') {
      return res.status(400).json({ ok: false, message: '参数无效' });
    }
    setSetting.run('auto_approve', autoApprove ? 'true' : 'false');
    res.json({ ok: true });
  });

  return router;
};
