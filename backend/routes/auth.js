const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function createToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

router.post('/register', async (req, res) => {
  const { name, email, password, bank_name, account_number, account_holder } = req.body;

  if (!name || !name.trim() || !email || !email.trim() || !password) {
    return res.status(400).json({ message: 'Nama, email, dan password wajib diisi' });
  }

  if (password.length < 6) {
    return res.status(400).json({ message: 'Password minimal 6 karakter' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: 'Email sudah terdaftar' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, bank_name, account_number, account_holder)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, bank_name, account_number, account_holder, created_at`,
      [
        name.trim(),
        normalizedEmail,
        passwordHash,
        bank_name ? bank_name.trim() : null,
        account_number ? account_number.trim() : null,
        account_holder ? account_holder.trim() : null,
      ]
    );

    const user = rows[0];
    const token = createToken(user);

    return res.status(201).json({
      message: 'Registrasi berhasil',
      token,
      user,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Email sudah terdaftar' });
    }
    return res.status(500).json({ message: 'Gagal mendaftarkan akun' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !email.trim() || !password) {
    return res.status(400).json({ message: 'Email dan password wajib diisi' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const { rows } = await pool.query(
      `SELECT id, name, email, password_hash, bank_name, account_number, account_holder, created_at
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Email atau password salah' });
    }

    const found = rows[0];
    const isMatch = await bcrypt.compare(password, found.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Email atau password salah' });
    }

    const user = {
      id: found.id,
      name: found.name,
      email: found.email,
      bank_name: found.bank_name,
      account_number: found.account_number,
      account_holder: found.account_holder,
      created_at: found.created_at,
    };

    const token = createToken(user);

    return res.status(200).json({
      message: 'Login berhasil',
      token,
      user,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memproses login' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, email, bank_name, account_number, account_holder, created_at
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan' });
    }

    return res.status(200).json({ user: rows[0] });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal mengambil profil pengguna' });
  }
});

router.put('/me', requireAuth, async (req, res) => {
  const { name, bank_name, account_number, account_holder } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Nama wajib diisi' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE users
       SET name = $1, bank_name = $2, account_number = $3, account_holder = $4
       WHERE id = $5
       RETURNING id, name, email, bank_name, account_number, account_holder, created_at`,
      [
        name.trim(),
        bank_name ? bank_name.trim() : null,
        account_number ? account_number.trim() : null,
        account_holder ? account_holder.trim() : null,
        req.user.id,
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan' });
    }

    return res.status(200).json({
      message: 'Profil berhasil diperbarui',
      user: rows[0],
    });
  } catch (err) {
    return res.status(500).json({ message: 'Gagal memperbarui profil' });
  }
});

module.exports = router;
