const jwt = require('jsonwebtoken');
const pool = require('../db');

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Token autentikasi tidak ditemukan' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Token autentikasi tidak valid' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, email: decoded.email };
    return next();
  } catch (err) {
    return res.status(401).json({ message: 'Token tidak valid atau sudah kedaluwarsa' });
  }
}

async function requireGroupMember(req, res, next) {
  const rawGroupId = req.params.groupId || req.params.id || (req.body && req.body.group_id);
  const groupId = Number(rawGroupId);

  if (!Number.isInteger(groupId) || groupId <= 0) {
    return res.status(400).json({ message: 'ID grup tidak valid' });
  }

  try {
    const { rows } = await pool.query(
      'SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(403).json({ message: 'Anda bukan anggota grup ini' });
    }

    req.groupId = groupId;
    return next();
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memeriksa keanggotaan grup' });
  }
}

module.exports = {
  requireAuth,
  requireGroupMember,
};
