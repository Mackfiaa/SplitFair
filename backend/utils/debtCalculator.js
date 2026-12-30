const pool = require('../db');

function toCents(value) {
  return Math.round(Number(value || 0) * 100);
}

function fromCents(cents) {
  if (!cents) {
    return 0;
  }
  return Number((cents / 100).toFixed(2));
}

function calculateGroupDebts({ members = [], expenses = [], splits = [], settlements = [] }) {
  const balanceMap = new Map();
  const memberMap = new Map();
  const pendingPayerIds = new Set();

  for (const member of members) {
    const memberId = Number(member.id);
    memberMap.set(memberId, member);
    balanceMap.set(memberId, 0);
  }

  for (const expense of expenses) {
    const payerId = Number(expense.paid_by);
    if (balanceMap.has(payerId)) {
      balanceMap.set(payerId, balanceMap.get(payerId) + toCents(expense.total_amount));
    }
  }

  for (const split of splits) {
    const userId = Number(split.user_id);
    if (balanceMap.has(userId)) {
      balanceMap.set(userId, balanceMap.get(userId) - toCents(split.amount_owed));
    }
  }

  for (const settlement of settlements) {
    const status = String(settlement.status || '').toUpperCase();
    const payerId = Number(settlement.payer_id);
    const receiverId = Number(settlement.receiver_id);

    if (status === 'PENDING') {
      pendingPayerIds.add(payerId);
      continue;
    }

    if (status !== 'CONFIRMED') {
      continue;
    }

    const amountCents = toCents(settlement.amount);
    if (balanceMap.has(payerId)) {
      balanceMap.set(payerId, balanceMap.get(payerId) + amountCents);
    }
    if (balanceMap.has(receiverId)) {
      balanceMap.set(receiverId, balanceMap.get(receiverId) - amountCents);
    }
  }

  const memberBalances = [];
  const debtors = [];
  const creditors = [];

  for (const member of members) {
    const memberId = Number(member.id);
    const balanceCents = balanceMap.get(memberId) || 0;
    const hasPendingSettlement = pendingPayerIds.has(memberId);

    let status = 'Lunas';
    if (balanceCents < 0) {
      status = hasPendingSettlement ? 'Menunggu Verifikasi' : 'Belum Bayar';
    }

    memberBalances.push({
      id: memberId,
      name: member.name,
      email: member.email,
      bank_name: member.bank_name || null,
      account_number: member.account_number || null,
      account_holder: member.account_holder || null,
      netBalance: fromCents(balanceCents),
      status,
    });

    if (balanceCents < 0) {
      debtors.push({
        member,
        remaining: -balanceCents,
      });
    } else if (balanceCents > 0) {
      creditors.push({
        member,
        remaining: balanceCents,
      });
    }
  }

  debtors.sort((a, b) => b.remaining - a.remaining || Number(a.member.id) - Number(b.member.id));
  creditors.sort((a, b) => b.remaining - a.remaining || Number(a.member.id) - Number(b.member.id));

  const simplifiedDebts = [];
  let debtorIdx = 0;
  let creditorIdx = 0;
  let totalRemainingCents = 0;

  while (debtorIdx < debtors.length && creditorIdx < creditors.length) {
    const debtor = debtors[debtorIdx];
    const creditor = creditors[creditorIdx];
    const transferCents = Math.min(debtor.remaining, creditor.remaining);

    if (transferCents > 0) {
      totalRemainingCents += transferCents;
      simplifiedDebts.push({
        fromUser: {
          id: Number(debtor.member.id),
          name: debtor.member.name,
          email: debtor.member.email,
        },
        toUser: {
          id: Number(creditor.member.id),
          name: creditor.member.name,
          email: creditor.member.email,
        },
        amount: fromCents(transferCents),
        receiverPaymentInfo: {
          bank_name: creditor.member.bank_name || null,
          account_number: creditor.member.account_number || null,
          account_holder: creditor.member.account_holder || null,
        },
      });
    }

    debtor.remaining -= transferCents;
    creditor.remaining -= transferCents;

    if (debtor.remaining === 0) {
      debtorIdx += 1;
    }
    if (creditor.remaining === 0) {
      creditorIdx += 1;
    }
  }

  const unsettledCount = memberBalances.filter((item) => item.netBalance < 0).length;

  return {
    memberBalances,
    simplifiedDebts,
    totalRemainingDebt: fromCents(totalRemainingCents),
    unsettledCount,
  };
}

async function getGroupFinancialData(groupId) {
  const [membersResult, expensesResult, splitsResult, settlementsResult] = await Promise.all([
    pool.query(
      `SELECT u.id, u.name, u.email, u.bank_name, u.account_number, u.account_holder, gm.joined_at
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
       WHERE gm.group_id = $1
       ORDER BY gm.joined_at ASC, u.id ASC`,
      [groupId]
    ),
    pool.query(
      `SELECT id, group_id, paid_by, title, category, total_amount, split_type, receipt_url, expense_date, created_at
       FROM expenses
       WHERE group_id = $1`,
      [groupId]
    ),
    pool.query(
      `SELECT es.id, es.expense_id, es.user_id, es.amount_owed
       FROM expense_splits es
       INNER JOIN expenses e ON e.id = es.expense_id
       WHERE e.group_id = $1`,
      [groupId]
    ),
    pool.query(
      `SELECT id, group_id, payer_id, receiver_id, amount, status, proof_url, rejection_reason, created_at, verified_at
       FROM settlements
       WHERE group_id = $1`,
      [groupId]
    ),
  ]);

  return {
    members: membersResult.rows,
    expenses: expensesResult.rows,
    splits: splitsResult.rows,
    settlements: settlementsResult.rows,
  };
}

module.exports = {
  toCents,
  fromCents,
  calculateGroupDebts,
  getGroupFinancialData,
};
