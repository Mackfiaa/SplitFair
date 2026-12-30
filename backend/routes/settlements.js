const fs = require('fs');
const express = require('express');
const pool = require('../db');
const { requireAuth, requireGroupMember } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { toCents, fromCents } = require('../utils/debtCalculator');

const router = express.Router();

function removeUploadedFile(file) {
  if (!file || !file.path) {
    return;
  }
  fs.unlink(file.path, () => {});
}

function formatAmountText(amount) {
  return Number(amount).toLocaleString('id-ID');
}

function formatSettlement(row) {
  return {
    id: row.id,
    group_id: row.group_id,
    payer_id: row.payer_id,
    payer_name: row.payer_name || null,
    payer_email: row.payer_email || null,
    receiver_id: row.receiver_id,
    receiver_name: row.receiver_name || null,
    receiver_email: row.receiver_email || null,
    receiver_payment_info: {
      bank_name: row.receiver_bank_name || null,
      account_number: row.receiver_account_number || null,
      account_holder: row.receiver_account_holder || null,
    },
    amount: Number(row.amount),
    proof_url: row.proof_url,
    status: row.status,
    rejection_reason: row.rejection_reason,
    created_at: row.created_at,
    verified_at: row.verified_at,
  };
}

router.get('/:groupId/settlements', requireAuth, requireGroupMember, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
        s.id,
        s.group_id,
        s.payer_id,
        payer.name AS payer_name,
        payer.email AS payer_email,
        s.receiver_id,
        receiver.name AS receiver_name,
        receiver.email AS receiver_email,
        receiver.bank_name AS receiver_bank_name,
        receiver.account_number AS receiver_account_number,
        receiver.account_holder AS receiver_account_holder,
        s.amount,
        s.proof_url,
        s.status,
        s.rejection_reason,
        s.created_at,
        s.verified_at
       FROM settlements s
       INNER JOIN users payer ON payer.id = s.payer_id
       INNER JOIN users receiver ON receiver.id = s.receiver_id
       WHERE s.group_id = $1
       ORDER BY s.created_at DESC, s.id DESC`,
      [req.groupId]
    );

    return res.status(200).json({
      settlements: rows.map(formatSettlement),
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil daftar settlement' });
  }
});

router.post(
  '/:groupId/settlements',
  requireAuth,
  requireGroupMember,
  upload.single('proof'),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: 'Bukti pembayaran wajib diunggah' });
    }

    const receiverId = Number(req.body.receiver_id);
    const amount = Number(req.body.amount);

    if (!Number.isInteger(receiverId) || receiverId <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'ID penerima pembayaran tidak valid' });
    }

    if (receiverId === req.user.id) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Tidak dapat mengirim pembayaran ke diri sendiri' });
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Nominal pembayaran harus lebih besar dari 0' });
    }

    const normalizedAmount = fromCents(toCents(amount));
    const proofUrl = `/uploads/${req.file.filename}`;

    const client = await pool.connect();
    try {
      const receiverMemberResult = await client.query(
        'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
        [req.groupId, receiverId]
      );

      if (receiverMemberResult.rows.length === 0) {
        removeUploadedFile(req.file);
        return res.status(400).json({ message: 'Penerima pembayaran bukan anggota grup ini' });
      }

      const [payerResult, groupResult] = await Promise.all([
        client.query('SELECT name FROM users WHERE id = $1', [req.user.id]),
        client.query('SELECT name FROM groups WHERE id = $1', [req.groupId]),
      ]);

      const payerName = payerResult.rows[0] ? payerResult.rows[0].name : 'Anggota';
      const groupName = groupResult.rows[0] ? groupResult.rows[0].name : 'grup';

      await client.query('BEGIN');

      const insertResult = await client.query(
        `INSERT INTO settlements (group_id, payer_id, receiver_id, amount, proof_url, status)
         VALUES ($1, $2, $3, $4, $5, 'PENDING')
         RETURNING id`,
        [req.groupId, req.user.id, receiverId, normalizedAmount, proofUrl]
      );

      const settlementId = insertResult.rows[0].id;
      const notificationMessage = `${payerName} mengirim bukti pembayaran sebesar Rp${formatAmountText(normalizedAmount)} di grup ${groupName} untuk diverifikasi`;

      await client.query(
        `INSERT INTO notifications (user_id, group_id, type, message)
         VALUES ($1, $2, $3, $4)`,
        [receiverId, req.groupId, 'SETTLEMENT_SUBMITTED', notificationMessage]
      );

      await client.query('COMMIT');

      const detailResult = await pool.query(
        `SELECT
          s.id,
          s.group_id,
          s.payer_id,
          payer.name AS payer_name,
          payer.email AS payer_email,
          s.receiver_id,
          receiver.name AS receiver_name,
          receiver.email AS receiver_email,
          receiver.bank_name AS receiver_bank_name,
          receiver.account_number AS receiver_account_number,
          receiver.account_holder AS receiver_account_holder,
          s.amount,
          s.proof_url,
          s.status,
          s.rejection_reason,
          s.created_at,
          s.verified_at
         FROM settlements s
         INNER JOIN users payer ON payer.id = s.payer_id
         INNER JOIN users receiver ON receiver.id = s.receiver_id
         WHERE s.id = $1`,
        [settlementId]
      );

      return res.status(201).json({
        message: 'Bukti pembayaran berhasil dikirim dan menunggu verifikasi',
        settlement: formatSettlement(detailResult.rows[0]),
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      removeUploadedFile(req.file);
      return res.status(500).json({ message: 'Gagal menyimpan bukti pembayaran' });
    } finally {
      client.release();
    }
  }
);

router.patch(
  '/:groupId/settlements/:settlementId/verify',
  requireAuth,
  requireGroupMember,
  async (req, res) => {
    const settlementId = Number(req.params.settlementId);
    const action = req.body.action ? String(req.body.action).trim().toUpperCase() : '';
    const rejectionReason = req.body.rejection_reason
      ? String(req.body.rejection_reason).trim()
      : '';

    if (!Number.isInteger(settlementId) || settlementId <= 0) {
      return res.status(400).json({ message: 'ID settlement tidak valid' });
    }

    if (action !== 'APPROVE' && action !== 'REJECT') {
      return res.status(400).json({ message: 'Action verifikasi harus APPROVE atau REJECT' });
    }

    if (action === 'REJECT' && !rejectionReason) {
      return res.status(400).json({ message: 'Alasan penolakan wajib diisi' });
    }

    const client = await pool.connect();
    try {
      const existingResult = await client.query(
        `SELECT
          s.id,
          s.group_id,
          s.payer_id,
          s.receiver_id,
          s.amount,
          s.status,
          g.name AS group_name,
          receiver.name AS receiver_name
         FROM settlements s
         INNER JOIN groups g ON g.id = s.group_id
         INNER JOIN users receiver ON receiver.id = s.receiver_id
         WHERE s.id = $1 AND s.group_id = $2`,
        [settlementId, req.groupId]
      );

      if (existingResult.rows.length === 0) {
        return res.status(404).json({ message: 'Settlement tidak ditemukan' });
      }

      const existing = existingResult.rows[0];

      if (Number(existing.receiver_id) !== req.user.id) {
        return res.status(403).json({
          message: 'Hanya penerima pembayaran yang dapat memverifikasi settlement ini',
        });
      }

      if (existing.status !== 'PENDING') {
        return res.status(400).json({ message: 'Settlement ini sudah diverifikasi sebelumnya' });
      }

      const nextStatus = action === 'APPROVE' ? 'CONFIRMED' : 'REJECTED';
      const nextReason = action === 'REJECT' ? rejectionReason : null;
      const notificationType = action === 'APPROVE' ? 'SETTLEMENT_APPROVED' : 'SETTLEMENT_REJECTED';
      const amountText = formatAmountText(existing.amount);
      const notificationMessage = action === 'APPROVE'
        ? `${existing.receiver_name} menyetujui pembayaran Anda sebesar Rp${amountText} di grup ${existing.group_name}`
        : `${existing.receiver_name} menolak pembayaran Anda sebesar Rp${amountText} di grup ${existing.group_name}. Alasan: ${rejectionReason}`;

      await client.query('BEGIN');

      await client.query(
        `UPDATE settlements
         SET status = $1, rejection_reason = $2, verified_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND group_id = $4`,
        [nextStatus, nextReason, settlementId, req.groupId]
      );

      await client.query(
        `INSERT INTO notifications (user_id, group_id, type, message)
         VALUES ($1, $2, $3, $4)`,
        [existing.payer_id, req.groupId, notificationType, notificationMessage]
      );

      await client.query('COMMIT');

      const detailResult = await pool.query(
        `SELECT
          s.id,
          s.group_id,
          s.payer_id,
          payer.name AS payer_name,
          payer.email AS payer_email,
          s.receiver_id,
          receiver.name AS receiver_name,
          receiver.email AS receiver_email,
          receiver.bank_name AS receiver_bank_name,
          receiver.account_number AS receiver_account_number,
          receiver.account_holder AS receiver_account_holder,
          s.amount,
          s.proof_url,
          s.status,
          s.rejection_reason,
          s.created_at,
          s.verified_at
         FROM settlements s
         INNER JOIN users payer ON payer.id = s.payer_id
         INNER JOIN users receiver ON receiver.id = s.receiver_id
         WHERE s.id = $1`,
        [settlementId]
      );

      return res.status(200).json({
        message: action === 'APPROVE'
          ? 'Pembayaran berhasil disetujui'
          : 'Pembayaran ditolak',
        settlement: formatSettlement(detailResult.rows[0]),
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return res.status(500).json({ message: 'Gagal memverifikasi settlement' });
    } finally {
      client.release();
    }
  }
);

module.exports = router;
