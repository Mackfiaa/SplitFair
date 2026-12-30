const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { toCents, fromCents, calculateGroupDebts } = require('../utils/debtCalculator');

const router = express.Router();

function groupByKey(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const mapKey = Number(row[key]);
    if (!map.has(mapKey)) {
      map.set(mapKey, []);
    }
    map.get(mapKey).push(row);
  }
  return map;
}

router.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const [groupsResult, unreadResult] = await Promise.all([
      pool.query(
        `SELECT g.id, g.name, g.category, g.invite_code, g.created_by, g.created_at
         FROM groups g
         INNER JOIN group_members gm ON gm.group_id = g.id
         WHERE gm.user_id = $1
         ORDER BY g.created_at DESC`,
        [req.user.id]
      ),
      pool.query(
        'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
        [req.user.id]
      ),
    ]);

    const groups = groupsResult.rows;
    const unreadNotificationsCount = unreadResult.rows[0] ? unreadResult.rows[0].count : 0;

    if (groups.length === 0) {
      return res.status(200).json({
        totalExpenses: 0,
        totalExpensesCount: 0,
        summary: {
          total_groups: 0,
          total_you_owe: 0,
          total_owed_to_you: 0,
          totalExpenses: 0,
          total_expenses: 0,
          total_expenses_count: 0,
          net_balance: 0,
          pending_verifications_count: 0,
          unread_notifications_count: unreadNotificationsCount,
        },
        groups: [],
        pending_verifications: [],
        recent_expenses: [],
      });
    }

    const groupIds = groups.map((group) => Number(group.id));

    const [
      membersResult,
      expensesResult,
      splitsResult,
      settlementsResult,
      pendingVerificationsResult,
      recentExpensesResult,
    ] = await Promise.all([
      pool.query(
        `SELECT gm.group_id, u.id, u.name, u.email, u.bank_name, u.account_number, u.account_holder
         FROM group_members gm
         INNER JOIN users u ON u.id = gm.user_id
         WHERE gm.group_id = ANY($1::int[])
         ORDER BY gm.joined_at ASC, u.id ASC`,
        [groupIds]
      ),
      pool.query(
        `SELECT id, group_id, paid_by, title, category, total_amount, split_type, receipt_url, expense_date, created_at
         FROM expenses
         WHERE group_id = ANY($1::int[])`,
        [groupIds]
      ),
      pool.query(
        `SELECT e.group_id, es.id, es.expense_id, es.user_id, es.amount_owed
         FROM expense_splits es
         INNER JOIN expenses e ON e.id = es.expense_id
         WHERE e.group_id = ANY($1::int[])`,
        [groupIds]
      ),
      pool.query(
        `SELECT id, group_id, payer_id, receiver_id, amount, status, proof_url, rejection_reason, created_at, verified_at
         FROM settlements
         WHERE group_id = ANY($1::int[])`,
        [groupIds]
      ),
      pool.query(
        `SELECT
          s.id,
          s.group_id,
          g.name AS group_name,
          s.payer_id,
          payer.name AS payer_name,
          s.amount,
          s.proof_url,
          s.status,
          s.created_at
         FROM settlements s
         INNER JOIN groups g ON g.id = s.group_id
         INNER JOIN users payer ON payer.id = s.payer_id
         WHERE s.group_id = ANY($1::int[])
           AND s.receiver_id = $2
           AND s.status = 'PENDING'
         ORDER BY s.created_at DESC`,
        [groupIds, req.user.id]
      ),
      pool.query(
        `SELECT
          e.id,
          e.group_id,
          g.name AS group_name,
          e.paid_by,
          u.name AS paid_by_name,
          e.title,
          e.category,
          e.total_amount,
          e.expense_date,
          e.created_at
         FROM expenses e
         INNER JOIN groups g ON g.id = e.group_id
         INNER JOIN users u ON u.id = e.paid_by
         WHERE e.group_id = ANY($1::int[])
         ORDER BY e.created_at DESC, e.id DESC
         LIMIT 5`,
        [groupIds]
      ),
    ]);

    const membersByGroup = groupByKey(membersResult.rows, 'group_id');
    const expensesByGroup = groupByKey(expensesResult.rows, 'group_id');
    const splitsByGroup = groupByKey(splitsResult.rows, 'group_id');
    const settlementsByGroup = groupByKey(settlementsResult.rows, 'group_id');

    let totalYouOweCents = 0;
    let totalOwedToYouCents = 0;
    let totalAllExpensesCents = 0;

    const groupSummaries = groups.map((group) => {
      const groupId = Number(group.id);
      const groupMembers = membersByGroup.get(groupId) || [];
      const groupExpenses = expensesByGroup.get(groupId) || [];
      const groupSplits = splitsByGroup.get(groupId) || [];
      const groupSettlements = settlementsByGroup.get(groupId) || [];

      const debtSummary = calculateGroupDebts({
        members: groupMembers,
        expenses: groupExpenses,
        splits: groupSplits,
        settlements: groupSettlements,
      });

      const myBalanceEntry = debtSummary.memberBalances.find(
        (member) => Number(member.id) === req.user.id
      );
      const myBalance = myBalanceEntry ? myBalanceEntry.netBalance : 0;
      const myBalanceCents = toCents(myBalance);

      if (myBalanceCents < 0) {
        totalYouOweCents += -myBalanceCents;
      } else if (myBalanceCents > 0) {
        totalOwedToYouCents += myBalanceCents;
      }

      const totalExpensesCents = groupExpenses.reduce(
        (acc, item) => acc + toCents(item.total_amount),
        0
      );
      totalAllExpensesCents += totalExpensesCents;

      return {
        id: group.id,
        name: group.name,
        category: group.category,
        invite_code: group.invite_code,
        created_by: group.created_by,
        created_at: group.created_at,
        member_count: groupMembers.length,
        total_expenses: fromCents(totalExpensesCents),
        remaining_debt: debtSummary.totalRemainingDebt,
        unsettled_count: debtSummary.unsettledCount,
        my_balance: myBalance,
        my_status: myBalanceEntry ? myBalanceEntry.status : 'Lunas',
      };
    });

    const totalExpenses = fromCents(totalAllExpensesCents);
    const totalExpensesCount = expensesResult.rows.length;

    return res.status(200).json({
      totalExpenses,
      totalExpensesCount,
      summary: {
        total_groups: groups.length,
        total_you_owe: fromCents(totalYouOweCents),
        total_owed_to_you: fromCents(totalOwedToYouCents),
        totalExpenses,
        total_expenses: totalExpenses,
        total_expenses_count: totalExpensesCount,
        net_balance: fromCents(totalOwedToYouCents - totalYouOweCents),
        pending_verifications_count: pendingVerificationsResult.rows.length,
        unread_notifications_count: unreadNotificationsCount,
      },
      groups: groupSummaries,
      pending_verifications: pendingVerificationsResult.rows.map((row) => ({
        id: row.id,
        group_id: row.group_id,
        group_name: row.group_name,
        payer_id: row.payer_id,
        payer_name: row.payer_name,
        amount: Number(row.amount),
        proof_url: row.proof_url,
        status: row.status,
        created_at: row.created_at,
      })),
      recent_expenses: recentExpensesResult.rows.map((row) => ({
        id: row.id,
        group_id: row.group_id,
        group_name: row.group_name,
        paid_by: row.paid_by,
        paid_by_name: row.paid_by_name,
        title: row.title,
        category: row.category || 'Lainnya',
        total_amount: Number(row.total_amount),
        expense_date: row.expense_date,
        created_at: row.created_at,
      })),
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil data dashboard' });
  }
});

router.get('/history', requireAuth, async (req, res) => {
  const typeFilter = req.query.type ? String(req.query.type).trim().toUpperCase() : '';
  const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : '';
  const rawGroupId = req.query.group_id;
  const groupIdFilter = rawGroupId !== undefined && rawGroupId !== '' ? Number(rawGroupId) : null;

  if (groupIdFilter !== null && (!Number.isInteger(groupIdFilter) || groupIdFilter <= 0)) {
    return res.status(400).json({ message: 'Filter group_id tidak valid' });
  }

  try {
    const includeExpenses = !typeFilter || typeFilter === 'EXPENSE';
    const includeSettlements = !typeFilter || typeFilter === 'SETTLEMENT';

    let expenses = [];
    let settlements = [];

    if (includeExpenses) {
      const expenseParams = [req.user.id];
      let expenseQuery = `
        SELECT
          e.id,
          e.group_id,
          g.name AS group_name,
          e.paid_by,
          payer.name AS paid_by_name,
          e.title,
          e.category,
          e.total_amount,
          e.split_type,
          e.receipt_url,
          e.expense_date,
          e.created_at,
          COALESCE(my_split.amount_owed, 0) AS my_share
        FROM expenses e
        INNER JOIN groups g ON g.id = e.group_id
        INNER JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = $1
        INNER JOIN users payer ON payer.id = e.paid_by
        LEFT JOIN expense_splits my_split ON my_split.expense_id = e.id AND my_split.user_id = $1
        WHERE (e.paid_by = $1 OR my_split.user_id IS NOT NULL)
      `;

      if (groupIdFilter !== null) {
        expenseParams.push(groupIdFilter);
        expenseQuery += ` AND e.group_id = $${expenseParams.length}`;
      }

      expenseQuery += ' ORDER BY e.created_at DESC, e.id DESC';

      const expenseResult = await pool.query(expenseQuery, expenseParams);
      expenses = expenseResult.rows.map((row) => ({
        activity_type: 'EXPENSE',
        id: row.id,
        group_id: row.group_id,
        group_name: row.group_name,
        paid_by: row.paid_by,
        paid_by_name: row.paid_by_name,
        title: row.title,
        category: row.category || 'Lainnya',
        total_amount: Number(row.total_amount),
        my_share: Number(row.my_share),
        split_type: row.split_type,
        receipt_url: row.receipt_url,
        expense_date: row.expense_date,
        created_at: row.created_at,
      }));
    }

    if (includeSettlements) {
      const settlementParams = [req.user.id];
      let settlementQuery = `
        SELECT
          s.id,
          s.group_id,
          g.name AS group_name,
          s.payer_id,
          payer.name AS payer_name,
          s.receiver_id,
          receiver.name AS receiver_name,
          s.amount,
          s.proof_url,
          s.status,
          s.rejection_reason,
          s.created_at,
          s.verified_at
        FROM settlements s
        INNER JOIN groups g ON g.id = s.group_id
        INNER JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = $1
        INNER JOIN users payer ON payer.id = s.payer_id
        INNER JOIN users receiver ON receiver.id = s.receiver_id
        WHERE (s.payer_id = $1 OR s.receiver_id = $1)
      `;

      if (groupIdFilter !== null) {
        settlementParams.push(groupIdFilter);
        settlementQuery += ` AND s.group_id = $${settlementParams.length}`;
      }

      if (statusFilter) {
        settlementParams.push(statusFilter);
        settlementQuery += ` AND UPPER(s.status) = $${settlementParams.length}`;
      }

      settlementQuery += ' ORDER BY s.created_at DESC, s.id DESC';

      const settlementResult = await pool.query(settlementQuery, settlementParams);
      settlements = settlementResult.rows.map((row) => ({
        activity_type: 'SETTLEMENT',
        id: row.id,
        group_id: row.group_id,
        group_name: row.group_name,
        payer_id: row.payer_id,
        payer_name: row.payer_name,
        receiver_id: row.receiver_id,
        receiver_name: row.receiver_name,
        role: Number(row.payer_id) === req.user.id ? 'payer' : 'receiver',
        amount: Number(row.amount),
        proof_url: row.proof_url,
        status: row.status,
        rejection_reason: row.rejection_reason,
        created_at: row.created_at,
        verified_at: row.verified_at,
      }));
    }

    const history = [...expenses, ...settlements].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    return res.status(200).json({
      history,
      expenses,
      settlements,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil riwayat transaksi' });
  }
});

router.get('/notifications', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
        n.id,
        n.user_id,
        n.group_id,
        g.name AS group_name,
        n.type,
        n.message,
        n.is_read,
        n.created_at
       FROM notifications n
       LEFT JOIN groups g ON g.id = n.group_id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC, n.id DESC`,
      [req.user.id]
    );

    const unreadCount = rows.filter((item) => !item.is_read).length;

    return res.status(200).json({
      notifications: rows,
      unread_count: unreadCount,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil notifikasi' });
  }
});

router.patch('/notifications/read-all', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.id]
    );

    return res.status(200).json({
      message: 'Semua notifikasi ditandai telah dibaca',
      updated_count: result.rowCount,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memperbarui status notifikasi' });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req, res) => {
  const notificationId = Number(req.params.id);

  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return res.status(400).json({ message: 'ID notifikasi tidak valid' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id, user_id, group_id, type, message, is_read, created_at`,
      [notificationId, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Notifikasi tidak ditemukan' });
    }

    return res.status(200).json({
      message: 'Notifikasi ditandai telah dibaca',
      notification: rows[0],
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memperbarui status notifikasi' });
  }
});

module.exports = router;
