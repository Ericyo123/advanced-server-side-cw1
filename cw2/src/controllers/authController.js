const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { validationResult } = require('express-validator');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../services/mailService');
require('dotenv').config();

const AuthController = {
    register: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { name, email, password } = req.body;
        const finalRole = 'alumni';

        try {
            const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
            if (existing.length > 0) {
                return res.status(409).json({ success: false, message: 'Email already registered.' });
            }

            const hashedPassword = await bcrypt.hash(password, 12);
            
            const rawToken = crypto.randomBytes(16).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

            // AUTO-VERIFY FOR DEVELOPMENT
            await db.execute(
                'INSERT INTO users (name, email, password, role, is_verified, verification_token, verification_expiry) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [name, email, hashedPassword, finalRole, 1, tokenHash, expiry]
            );

            const [newUser] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
            if (newUser.length > 0) {
                await db.execute(
                    'INSERT INTO password_history (user_id, password_hash) VALUES (?, ?)',
                    [newUser[0].id, hashedPassword]
                );
            }

            // Graceful email handling
            try {
                await sendVerificationEmail(email, name, rawToken);
            } catch (mailErr) {
                console.warn('Mail delivery skipped or failed:', mailErr.message);
            }

            res.status(201).json({ 
                success: true, 
                message: 'Registration successful! Account is auto-verified for development.'
            });
        } catch (err) {
            console.error('Register error:', err);
            res.status(500).json({ success: false, message: 'Server error during registration.' });
        }
    },

    login: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { email, password } = req.body;

        try {
            const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
            if (users.length === 0) {
                return res.status(401).json({ success: false, message: 'Invalid email or password.' });
            }

            const user = users[0];
            if (!user.is_verified) {
                return res.status(403).json({ success: false, message: 'Please verify your email before logging in.' });
            }

            const match = await bcrypt.compare(password, user.password);
            if (!match) {
                return res.status(401).json({ success: false, message: 'Invalid email or password.' });
            }

            const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

            await db.execute(
                'INSERT INTO usage_logs (user_id, endpoint, method) VALUES (?, ?, ?)',
                [user.id, 'AUTH LOGIN', 'POST']
            );

            req.session.userId = user.id;
            req.session.email = user.email;
            req.session.role = user.role;

            res.json({ 
                success: true,
                message: 'Login successful.',
                access_token: token, 
                user: { id: user.id, name: user.name, email: user.email, role: user.role } 
            });
        } catch (err) {
            console.error('Login error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    },

    logout: async (req, res) => {
        req.session.destroy((err) => {
            if (err) {
                return res.status(500).json({ success: false, message: 'Could not log out.' });
            }
            res.clearCookie('connect.sid');
            res.json({ success: true, message: 'Logged out successfully.' });
        });
    },

    verify: async (req, res) => {
        const token = req.body.token || req.query.token;
        if (!token) return res.status(400).json({ success: false, message: 'Verification token missing.' });

        try {
            const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
            const [users] = await db.execute(
                'SELECT id, verification_expiry FROM users WHERE verification_token = ? AND is_verified = 0',
                [tokenHash]
            );

            if (users.length === 0) {
                return res.status(400).json({ success: false, message: 'Invalid or already used token.' });
            }

            const user = users[0];
            if (new Date() > new Date(user.verification_expiry)) {
                return res.status(400).json({ success: false, message: 'Verification token has expired.' });
            }

            await db.execute(
                'UPDATE users SET is_verified = 1, verification_token = NULL, verification_expiry = NULL WHERE id = ?',
                [user.id]
            );

            await db.execute('INSERT IGNORE INTO profiles (user_id) VALUES (?)', [user.id]).catch(()=>null);

            res.json({ success: true, message: 'Account verified successfully.' });
        } catch (err) {
            console.error('Verify error:', err);
            res.status(500).json({ success: false, message: 'Something went wrong during verification.' });
        }
    },

    resendVerification: async (req, res) => {
        const { email } = req.body;
        if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

        try {
            const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
            if (users.length > 0 && !users[0].is_verified) {
                const rawToken = crypto.randomBytes(16).toString('hex');
                const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
                const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

                await db.execute(
                    'UPDATE users SET verification_token = ?, verification_expiry = ? WHERE id = ?',
                    [tokenHash, expiry, users[0].id]
                );

                await sendVerificationEmail(email, users[0].name, rawToken);
            }
            res.json({ success: true, message: 'If the email exists and is unverified, a new link has been sent.' });
        } catch (err) {
            console.error('Resend verify error:', err);
            res.status(500).json({ success: false, message: 'Failed to resend verification.' });
        }
    },

    forgotPassword: async (req, res) => {
        const { email } = req.body;
        try {
            const [users] = await db.execute('SELECT id, name FROM users WHERE email = ?', [email]);
            if (users.length === 0) {
                return res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
            }

            const rawToken = crypto.randomBytes(16).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiry = new Date(Date.now() + 60 * 60 * 1000);

            await db.execute(
                'UPDATE users SET reset_token = ?, reset_expiry = ? WHERE id = ?',
                [tokenHash, expiry, users[0].id]
            );

            await sendPasswordResetEmail(email, users[0].name, rawToken);
            res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
        } catch (err) {
            console.error('Forgot password error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    },

    resetPassword: async (req, res) => {
        const { token, password } = req.body;
        try {
            const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
            const [users] = await db.execute(
                'SELECT id, reset_expiry FROM users WHERE reset_token = ?',
                [tokenHash]
            );

            if (users.length === 0) {
                return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
            }

            if (new Date() > new Date(users[0].reset_expiry)) {
                return res.status(400).json({ success: false, message: 'Reset token has expired.' });
            }

            const [history] = await db.execute(
                'SELECT password_hash FROM password_history WHERE user_id = ? ORDER BY changed_at DESC LIMIT 3',
                [users[0].id]
            );

            for (const entry of history) {
                const isReused = await bcrypt.compare(password, entry.password_hash);
                if (isReused) {
                    return res.status(400).json({
                        success: false,
                        message: 'This password has been used recently. Please choose a different password.'
                    });
                }
            }

            const hashedPassword = await bcrypt.hash(password, 12);
            await db.execute(
                'UPDATE users SET password = ?, reset_token = NULL, reset_expiry = NULL WHERE id = ?',
                [hashedPassword, users[0].id]
            );

            await db.execute(
                'INSERT INTO password_history (user_id, password_hash) VALUES (?, ?)',
                [users[0].id, hashedPassword]
            );

            res.json({ success: true, message: 'Password reset successfully.' });
        } catch (err) {
            console.error('Reset password error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    },

    me: async (req, res) => {
        try {
            const [users] = await db.execute('SELECT id, name, email, role FROM users WHERE id = ?', [req.user.id]);
            if (users.length === 0) return res.status(404).json({ error: 'User not found' });
            res.json({ 
                user: users[0],
                scope: req.key_scope || 'none',
                token_type: req.token_type
            });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch user' });
        }
    },

    changePassword: async (req, res) => {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: 'Current and new passwords are required.' });
        }

        try {
            const [users] = await db.execute('SELECT password FROM users WHERE id = ?', [req.user.id]);
            const user = users[0];

            const match = await bcrypt.compare(currentPassword, user.password);
            if (!match) {
                return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
            }

            // Check history
            const [history] = await db.execute(
                'SELECT password_hash FROM password_history WHERE user_id = ? ORDER BY changed_at DESC LIMIT 3',
                [req.user.id]
            );

            for (const entry of history) {
                const isReused = await bcrypt.compare(newPassword, entry.password_hash);
                if (isReused) {
                    return res.status(400).json({
                        success: false,
                        message: 'This password has been used recently. Please choose a different one.'
                    });
                }
            }

            const hashedPassword = await bcrypt.hash(newPassword, 12);
            await db.execute('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);
            await db.execute('INSERT INTO password_history (user_id, password_hash) VALUES (?, ?)', [req.user.id, hashedPassword]);

            res.json({ success: true, message: 'Password changed successfully.' });
        } catch (err) {
            console.error('Change password error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    }
};

module.exports = AuthController;
