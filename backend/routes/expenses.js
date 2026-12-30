const fs = require('fs');
const path = require('path');
const express = require('express');
const pool = require('../db');
const { requireAuth, requireGroupMember } = require('../middleware/auth');
const upload = require('../middleware/upload');
const {
  toCents,
  fromCents,
  calculateGroupDebts,
  getGroupFinancialData,
} = require('../utils/debtCalculator');

const router = express.Router();

const SUMMARY_CATEGORIES = ['Penginapan', 'Konsumsi', 'Transportasi', 'Lainnya'];

function removeUploadedFile(file) {
  if (!file || !file.path) {
    return;
  }
  fs.unlink(file.path, () => {});
}

function removeReceiptByUrl(receiptUrl) {
  if (!receiptUrl || !receiptUrl.startsWith('/uploads/')) {
    return;
  }
  const filename = path.basename(receiptUrl);
  const fullPath = path.join(__dirname, '..', 'uploads', filename);
  fs.unlink(fullPath, () => {});
}

function parseJsonValue(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }
  if (typeof rawValue === 'string') {
    return JSON.parse(rawValue);
  }
  return rawValue;
}

function normalizeCategory(category) {
  if (!category || !String(category).trim()) {
    return 'Lainnya';
  }
  const trimmed = String(category).trim();
  const matched = SUMMARY_CATEGORIES.find(
    (item) => item.toLowerCase() === trimmed.toLowerCase()
  );
  return matched || trimmed;
}

function mapCategoryForSummary(category) {
  const normalized = normalizeCategory(category);
  if (SUMMARY_CATEGORIES.includes(normalized)) {
    return normalized;
  }
  return 'Lainnya';
}

function buildEqualSplits(totalAmount, participantIds) {
  const count = participantIds.length;

  if (Number.isInteger(totalAmount)) {
    const baseAmount = Math.floor(totalAmount / count);
    const remainder = totalAmount - baseAmount * count;
    return participantIds.map((userId, index) => ({
      user_id: userId,
      amount_owed: index === 0 ? baseAmount + remainder : baseAmount,
    }));
  }

  const totalCents = toCents(totalAmount);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;
  return participantIds.map((userId, index) => ({
    user_id: userId,
    amount_owed: fromCents(index === 0 ? baseCents + remainderCents : baseCents),
  }));
}

router.get('/:groupId/expenses', requireAuth, requireGroupMember, async (req, res) => {
  try {
    const [expensesResult, splitsResult] = await Promise.all([
      pool.query(
        `SELECT
          e.id,
          e.group_id,
          e.paid_by,
          u.name AS paid_by_name,
          u.email AS paid_by_email,
          e.title,
          e.category,
          e.total_amount,
          e.split_type,
          e.receipt_url,
          e.expense_date,
          e.created_at
         FROM expenses e
         INNER JOIN users u ON u.id = e.paid_by
         WHERE e.group_id = $1
         ORDER BY e.expense_date DESC, e.created_at DESC, e.id DESC`,
        [req.groupId]
      ),
      pool.query(
        `SELECT
          es.id,
          es.expense_id,
          es.user_id,
          u.name AS user_name,
          u.email AS user_email,
          es.amount_owed
         FROM expense_splits es
         INNER JOIN expenses e ON e.id = es.expense_id
         INNER JOIN users u ON u.id = es.user_id
         WHERE e.group_id = $1
         ORDER BY es.id ASC`,
        [req.groupId]
      ),
    ]);

    const splitsByExpense = new Map();
    for (const row of splitsResult.rows) {
      if (!splitsByExpense.has(row.expense_id)) {
        splitsByExpense.set(row.expense_id, []);
      }
      splitsByExpense.get(row.expense_id).push({
        id: row.id,
        user_id: row.user_id,
        user_name: row.user_name,
        user_email: row.user_email,
        amount_owed: Number(row.amount_owed),
      });
    }

    const expenses = expensesResult.rows.map((row) => ({
      id: row.id,
      group_id: row.group_id,
      paid_by: row.paid_by,
      paid_by_name: row.paid_by_name,
      paid_by_email: row.paid_by_email,
      title: row.title,
      category: row.category || 'Lainnya',
      total_amount: Number(row.total_amount),
      split_type: row.split_type,
      receipt_url: row.receipt_url,
      expense_date: row.expense_date,
      created_at: row.created_at,
      splits: splitsByExpense.get(row.id) || [],
    }));

    return res.status(200).json({ expenses });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil daftar pengeluaran' });
  }
});

router.post(
  '/:groupId/expenses',
  requireAuth,
  requireGroupMember,
  upload.single('receipt'),
  async (req, res) => {
    const title = req.body.title ? String(req.body.title).trim() : '';
    const category = normalizeCategory(req.body.category);
    const totalAmount = Number(req.body.total_amount);
    const splitType = req.body.split_type
      ? String(req.body.split_type).trim().toUpperCase()
      : 'EQUAL';
    const paidBy = req.body.paid_by !== undefined && req.body.paid_by !== ''
      ? Number(req.body.paid_by)
      : req.user.id;
    const expenseDate = req.body.expense_date ? String(req.body.expense_date).trim() : null;

    if (!title) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Judul pengeluaran wajib diisi' });
    }

    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Total pengeluaran harus lebih besar dari 0' });
    }

    if (splitType !== 'EQUAL' && splitType !== 'CUSTOM') {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Tipe pembagian harus EQUAL atau CUSTOM' });
    }

    if (!Number.isInteger(paidBy) || paidBy <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'ID pembayar tidak valid' });
    }

    if (expenseDate && !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Format tanggal pengeluaran harus YYYY-MM-DD' });
    }

    let parsedSplits = null;
    let parsedParticipantIds = null;
    try {
      parsedSplits = parseJsonValue(req.body.splits);
      parsedParticipantIds = parseJsonValue(req.body.participant_ids);
    } catch (err) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Format data pembagian tidak valid' });
    }

    const client = await pool.connect();
    try {
      const membersResult = await client.query(
        `SELECT user_id
         FROM group_members
         WHERE group_id = $1
         ORDER BY joined_at ASC, user_id ASC`,
        [req.groupId]
      );

      const groupMemberIds = membersResult.rows.map((row) => Number(row.user_id));
      const memberIdSet = new Set(groupMemberIds);

      if (!memberIdSet.has(paidBy)) {
        removeUploadedFile(req.file);
        return res.status(400).json({ message: 'Pembayar harus merupakan anggota grup ini' });
      }

      let finalSplits = [];

      if (splitType === 'EQUAL') {
        let participantIds = groupMemberIds;

        if (parsedParticipantIds !== null) {
          if (!Array.isArray(parsedParticipantIds) || parsedParticipantIds.length === 0) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Daftar peserta wajib berupa array yang tidak kosong' });
          }
          participantIds = parsedParticipantIds.map((id) => Number(id));
        } else if (parsedSplits !== null) {
          if (!Array.isArray(parsedSplits) || parsedSplits.length === 0) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Daftar pembagian wajib berupa array yang tidak kosong' });
          }
          participantIds = parsedSplits.map((item) =>
            typeof item === 'object' && item !== null ? Number(item.user_id) : Number(item)
          );
        }

        const uniqueParticipants = new Set();
        for (const userId of participantIds) {
          if (!Number.isInteger(userId) || !memberIdSet.has(userId)) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Semua peserta pembagian harus merupakan anggota grup ini' });
          }
          if (uniqueParticipants.has(userId)) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Terdapat peserta duplikat pada pembagian pengeluaran' });
          }
          uniqueParticipants.add(userId);
        }

        finalSplits = buildEqualSplits(totalAmount, participantIds);
      } else {
        if (!Array.isArray(parsedSplits) || parsedSplits.length === 0) {
          removeUploadedFile(req.file);
          return res.status(400).json({ message: 'Rincian pembagian custom wajib diisi' });
        }

        const seenUsers = new Set();
        let totalSplitCents = 0;

        for (const item of parsedSplits) {
          if (!item || typeof item !== 'object') {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Format rincian pembagian custom tidak valid' });
          }

          const userId = Number(item.user_id);
          const rawAmount = item.amount_owed !== undefined ? item.amount_owed : item.amount;
          const amountOwed = Number(rawAmount);

          if (!Number.isInteger(userId) || !memberIdSet.has(userId)) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Semua peserta pembagian harus merupakan anggota grup ini' });
          }

          if (seenUsers.has(userId)) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Terdapat peserta duplikat pada pembagian custom' });
          }

          if (!Number.isFinite(amountOwed) || amountOwed < 0) {
            removeUploadedFile(req.file);
            return res.status(400).json({ message: 'Nominal bagian anggota harus bernilai 0 atau lebih' });
          }

          seenUsers.add(userId);
          totalSplitCents += toCents(amountOwed);
          finalSplits.push({
            user_id: userId,
            amount_owed: fromCents(toCents(amountOwed)),
          });
        }

        if (totalSplitCents !== toCents(totalAmount)) {
          removeUploadedFile(req.file);
          return res.status(400).json({
            message: 'Total pembagian custom harus sama dengan total pengeluaran',
          });
        }
      }

      const receiptUrl = req.file ? `/uploads/${req.file.filename}` : null;

      await client.query('BEGIN');

      const expenseResult = await client.query(
        `INSERT INTO expenses (group_id, paid_by, title, category, total_amount, split_type, receipt_url, expense_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, CURRENT_DATE))
         RETURNING id, group_id, paid_by, title, category, total_amount, split_type, receipt_url, expense_date, created_at`,
        [
          req.groupId,
          paidBy,
          title,
          category,
          fromCents(toCents(totalAmount)),
          splitType,
          receiptUrl,
          expenseDate,
        ]
      );

      const createdExpense = expenseResult.rows[0];

      for (const split of finalSplits) {
        await client.query(
          `INSERT INTO expense_splits (expense_id, user_id, amount_owed)
           VALUES ($1, $2, $3)`,
          [createdExpense.id, split.user_id, split.amount_owed]
        );
      }

      await client.query('COMMIT');

      const [payerResult, splitRowsResult] = await Promise.all([
        pool.query('SELECT name, email FROM users WHERE id = $1', [createdExpense.paid_by]),
        pool.query(
          `SELECT es.id, es.user_id, u.name AS user_name, u.email AS user_email, es.amount_owed
           FROM expense_splits es
           INNER JOIN users u ON u.id = es.user_id
           WHERE es.expense_id = $1
           ORDER BY es.id ASC`,
          [createdExpense.id]
        ),
      ]);

      const payer = payerResult.rows[0] || {};

      return res.status(201).json({
        message: 'Pengeluaran berhasil ditambahkan',
        expense: {
          id: createdExpense.id,
          group_id: createdExpense.group_id,
          paid_by: createdExpense.paid_by,
          paid_by_name: payer.name || null,
          paid_by_email: payer.email || null,
          title: createdExpense.title,
          category: createdExpense.category,
          total_amount: Number(createdExpense.total_amount),
          split_type: createdExpense.split_type,
          receipt_url: createdExpense.receipt_url,
          expense_date: createdExpense.expense_date,
          created_at: createdExpense.created_at,
          splits: splitRowsResult.rows.map((row) => ({
            id: row.id,
            user_id: row.user_id,
            user_name: row.user_name,
            user_email: row.user_email,
            amount_owed: Number(row.amount_owed),
          })),
        },
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      removeUploadedFile(req.file);
      return res.status(500).json({ message: 'Gagal menambahkan pengeluaran' });
    } finally {
      client.release();
    }
  }
);

router.delete(
  '/:groupId/expenses/:expenseId',
  requireAuth,
  requireGroupMember,
  async (req, res) => {
    const expenseId = Number(req.params.expenseId);

    if (!Number.isInteger(expenseId) || expenseId <= 0) {
      return res.status(400).json({ message: 'ID pengeluaran tidak valid' });
    }

    try {
      const { rows } = await pool.query(
        'SELECT id, paid_by, receipt_url FROM expenses WHERE id = $1 AND group_id = $2',
        [expenseId, req.groupId]
      );

      if (rows.length === 0) {
        return res.status(404).json({ message: 'Pengeluaran tidak ditemukan' });
      }

      const expense = rows[0];
      if (Number(expense.paid_by) !== req.user.id) {
        return res.status(403).json({
          message: 'Hanya pembuat pengeluaran yang dapat menghapus pengeluaran ini',
        });
      }

      await pool.query('DELETE FROM expenses WHERE id = $1 AND group_id = $2', [
        expenseId,
        req.groupId,
      ]);

      removeReceiptByUrl(expense.receipt_url);

      return res.status(200).json({ message: 'Pengeluaran berhasil dihapus' });
    } catch (err) {
      return res.status(500).json({ message: 'Gagal menghapus pengeluaran' });
    }
  }
);

router.get('/:groupId/summary', requireAuth, requireGroupMember, async (req, res) => {
  try {
    const groupResult = await pool.query(
      `SELECT id, name, category, invite_code, created_by, created_at
       FROM groups
       WHERE id = $1`,
      [req.groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ message: 'Grup tidak ditemukan' });
    }

    const group = groupResult.rows[0];
    const financialData = await getGroupFinancialData(req.groupId);
    const debtSummary = calculateGroupDebts(financialData);

    const categoryTotalsCents = {
      Penginapan: 0,
      Konsumsi: 0,
      Transportasi: 0,
      Lainnya: 0,
    };

    let totalExpensesCents = 0;
    for (const expense of financialData.expenses) {
      const amountCents = toCents(expense.total_amount);
      totalExpensesCents += amountCents;
      const bucket = mapCategoryForSummary(expense.category);
      categoryTotalsCents[bucket] += amountCents;
    }

    const totalExpenses = fromCents(totalExpensesCents);
    const categoryBreakdown = SUMMARY_CATEGORIES.map((category) => {
      const totalCents = categoryTotalsCents[category];
      const percentage = totalExpensesCents > 0
        ? Number(((totalCents / totalExpensesCents) * 100).toFixed(2))
        : 0;
      return {
        category,
        total: fromCents(totalCents),
        percentage,
      };
    });

    return res.status(200).json({
      group: {
        ...group,
        member_count: financialData.members.length,
      },
      total_expenses: totalExpenses,
      remaining_debt: debtSummary.totalRemainingDebt,
      unsettled_count: debtSummary.unsettledCount,
      category_breakdown: categoryBreakdown,
      members: debtSummary.memberBalances,
      simplified_debts: debtSummary.simplifiedDebts,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil ringkasan grup' });
  }
});

module.exports = router;
