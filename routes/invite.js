const express = require('express');
const router = express.Router();
const {
  upsertInvite,
  findByEmail,
  updateAfterApiCall,
  updateRemoved,
  insertRemoved,
  getSetting,
} = require('../db');
const { inviteTester, findBetaTesterByEmail, removeTesterFromGroup } = require('../appstore');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Submit Apple ID for TestFlight invitation
router.post('/api/invite', async (req, res) => {
  try {
    const { email, nickname } = req.body;

    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ ok: false, message: '请输入有效的 Apple ID（邮箱格式）' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254) {
      return res.status(400).json({ ok: false, message: '邮箱地址过长' });
    }

    const existing = findByEmail.get(normalizedEmail);
    if (existing && existing.status !== 'removed') {
      return res.status(409).json({ ok: false, message: '该 Apple ID 已经提交过申请' });
    }

    // Upsert (handles re-submission after self-removal)
    const cleanNickname = (nickname || '').trim().slice(0, 50); // max 50 chars
    upsertInvite.run(normalizedEmail, cleanNickname);
    const invite = findByEmail.get(normalizedEmail);
    const inviteId = invite.id;

    const autoApprove = getSetting.get('auto_approve')?.value === 'true';

    if (autoApprove) {
      try {
        const { testerId } = await inviteTester(normalizedEmail, cleanNickname || undefined, undefined);
        updateAfterApiCall.run('invited', testerId, '', inviteId);
        return res.json({ ok: true, message: 'TestFlight 邀请已发送，请检查你的邮箱！' });
      } catch (apiErr) {
        const errorMsg = apiErr.message || JSON.stringify(apiErr);
        updateAfterApiCall.run('failed', '', errorMsg, inviteId);
        console.error('App Store Connect API error:', apiErr);
        return res.json({ ok: true, message: '申请已提交，管理员将尽快处理你的邀请。' });
      }
    } else {
      return res.json({ ok: true, message: '申请已提交，管理员审核后将发送邀请。' });
    }
  } catch (err) {
    console.error('Invite error:', err);
    return res.status(500).json({ ok: false, message: '服务器错误，请稍后重试' });
  }
});

// Self-removal from TestFlight beta group
router.post('/api/remove', async (req, res) => {
  try {
    const { email, reason, feedback } = req.body;

    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ ok: false, message: '请输入有效的 Apple ID（邮箱格式）' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = findByEmail.get(normalizedEmail);

    if (existing?.status === 'removed') {
      return res.status(409).json({ ok: false, message: '该 Apple ID 已从测试组中移除' });
    }

    // Try to get tester ID from DB first, then fall back to API search
    let testerId = existing?.api_tester_id || null;

    if (!testerId) {
      try {
        const result = await findBetaTesterByEmail(normalizedEmail);
        if (result?.data?.length > 0) {
          testerId = result.data[0].id;
        }
      } catch (e) {
        console.error('Error finding tester by email:', e);
      }
    }

    if (!testerId) {
      return res.status(404).json({ ok: false, message: '未在测试组中找到该 Apple ID' });
    }

    // Remove from beta group
    try {
      await removeTesterFromGroup(testerId);
    } catch (e) {
      if (e.status === 404 || e.status === 409) {
        return res.status(404).json({ ok: false, message: '该 Apple ID 不在测试组中' });
      }
      console.error('Remove from group error:', e);
      throw e;
    }

    const cleanReason   = (reason   || '').trim().slice(0, 50);
    const cleanFeedback = (feedback || '').trim().slice(0, 500);

    // Update DB record
    if (existing) {
      updateRemoved.run(cleanReason, cleanFeedback, normalizedEmail);
    } else {
      insertRemoved.run(normalizedEmail, cleanReason, cleanFeedback);
    }

    return res.json({ ok: true, message: '已成功从测试组中移除' });
  } catch (err) {
    console.error('Remove error:', err);
    return res.status(500).json({ ok: false, message: '服务器错误，请稍后重试' });
  }
});

module.exports = router;
