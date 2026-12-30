const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function generateInviteCode() {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += letters[crypto.randomInt(0, letters.length)];
  }
  return code;
}

function formatGroup(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    invite_code: row.invite_code,
    created_by: row.created_by,
    created_at: row.created_at,
    member_count: Number(row.member_count || 0),
    total_expenses: Number(row.total_expenses || 0),
  };
}

router.get('/', requireAuth, async (req, res) => {
  const category = req.query.category ? req.query.category.trim() : '';
  const params = [req.user.id];
  let query = `
    SELECT
      g.id,
      g.name,
      g.category,
      g.invite_code,
      g.created_by,
      g.created_at,
      (SELECT COUNT(*)::int FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
      (SELECT COALESCE(SUM(e.total_amount), 0) FROM expenses e WHERE e.group_id = g.id) AS total_expenses
    FROM groups g
    INNER JOIN group_members gm ON gm.group_id = g.id
    WHERE gm.user_id = $1
  `;

  if (category) {
    params.push(category);
    query += ` AND LOWER(g.category) = LOWER($${params.length})`;
  }

  query += ' ORDER BY g.created_at DESC';

  try {
    const { rows } = await pool.query(query, params);
    return res.status(200).json({ groups: rows.map(formatGroup) });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil daftar grup' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  const { name, category } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Nama grup wajib diisi' });
  }

  const groupName = name.trim();
  const groupCategory = category && category.trim() ? category.trim() : 'Lainnya';

  const client = await pool.connect();
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const inviteCode = generateInviteCode();
      try {
        await client.query('BEGIN');

        const groupResult = await client.query(
          `INSERT INTO groups (name, category, invite_code, created_by)
           VALUES ($1, $2, $3, $4)
           RETURNING id, name, category, invite_code, created_by, created_at`,
          [groupName, groupCategory, inviteCode, req.user.id]
        );

        const group = groupResult.rows[0];

        await client.query(
          'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
          [group.id, req.user.id]
        );

        await client.query('COMMIT');

        return res.status(201).json({
          message: 'Grup berhasil dibuat',
          group: {
            ...group,
            member_count: 1,
            total_expenses: 0,
          },
        });
      } catch (err) {
        await client.query('ROLLBACK');
        if (err.code === '23505' && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    return res.status(500).json({ message: 'Gagal membuat kode undangan unik' });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal membuat grup' });
  } finally {
    client.release();
  }
});

router.post('/join', requireAuth, async (req, res) => {
  const { invite_code } = req.body;

  if (!invite_code || !invite_code.trim()) {
    return res.status(400).json({ message: 'Kode undangan wajib diisi' });
  }

  const normalizedCode = invite_code.trim().toUpperCase();

  try {
    const groupResult = await pool.query(
      'SELECT id, name, category, invite_code, created_by, created_at FROM groups WHERE invite_code = $1',
      [normalizedCode]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ message: 'Kode undangan tidak ditemukan' });
    }

    const targetGroup = groupResult.rows[0];

    const membership = await pool.query(
      'SELECT id FROM group_members WHERE group_id = $1 AND user_id = $2',
      [targetGroup.id, req.user.id]
    );

    if (membership.rows.length > 0) {
      return res.status(409).json({ message: 'Anda sudah menjadi anggota grup ini' });
    }

    await pool.query(
      'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
      [targetGroup.id, req.user.id]
    );

    const summaryResult = await pool.query(
      `SELECT
        g.id,
        g.name,
        g.category,
        g.invite_code,
        g.created_by,
        g.created_at,
        (SELECT COUNT(*)::int FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
        (SELECT COALESCE(SUM(e.total_amount), 0) FROM expenses e WHERE e.group_id = g.id) AS total_expenses
       FROM groups g
       WHERE g.id = $1`,
      [targetGroup.id]
    );

    return res.status(200).json({
      message: 'Berhasil bergabung ke grup',
      group: formatGroup(summaryResult.rows[0]),
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Anda sudah menjadi anggota grup ini' });
    }
    return res.status(500).json({ message: 'Gagal bergabung ke grup' });
  }
});

module.exports = router;
