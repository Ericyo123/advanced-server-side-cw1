const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { validationResult } = require('express-validator');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../services/mailService');
require('dotenv').config();

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication and account management
 */

const AuthController = {
    /**
     * @swagger
     * /auth/register:
     *   post:
     *     summary: Register a new alumni account
     *     description: Creates a new alumni account. All inputs (name, email) are automatically sanitized on the server to prevent XSS attacks.
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [name, email, password]
     *             properties:
     *               name: { type: string, example: 'Jane Doe' }
     *               email: { type: string, example: 'jane@uow.ac.uk' }
     *               password: { type: string, example: 'MyP@ss1234' }
     *     responses:
     *       201:
     *         description: Registration successful, verification email sent
     *       400:
     *         description: Validation errors
     *       409:
     *         description: Email already registered
     */
    register: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { name, email, password } = req.body;
        const finalRole = 'alumni'; // Force alumni role for public registration

        try {
            // Check if user exists
            const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
            if (existing.length > 0) {
                return res.status(409).json({ success: false, message: 'Email already registered.' });
            }

            const hashedPassword = await bcrypt.hash(password, 12);
            
            // Generate crypto-random token and hash it for DB storage
            const rawToken = crypto.randomBytes(16).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

            await db.execute(
                'INSERT INTO users (name, email, password, role, verification_token, verification_expiry) VALUES (?, ?, ?, ?, ?, ?)',
                [name, email, hashedPassword, finalRole, tokenHash, expiry]
            );

            // Send Verification Email
            await sendVerificationEmail(email, name, rawToken);

            res.status(201).json({ 
                success: true, 
                message: 'Registration successful. Please check your email to verify your account.'
            });
        } catch (err) {
            console.error('Register error:', err);
            res.status(500).json({ success: false, message: 'Server error during registration.' });
        }
    },

    /**
     * @swagger
     * /auth/login:
     *   post:
     *     summary: Sign in to account
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [email, password]
     *             properties:
     *               email: { type: string, example: 'jane@uow.ac.uk' }
     *               password: { type: string, example: 'MyP@ss1234' }
     *     responses:
     *       200:
     *         description: Returns JWT access token and user object
     *       401:
     *         description: Invalid credentials
     *       403:
     *         description: Email not verified
     */
    login: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { email, password } = req.body;

        try {
            const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
            if (users.length === 0) {
                // Don't reveal whether email exists (security best practice)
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

            // Audit Login (Rubric Requirement)
            await db.execute(
                'INSERT INTO usage_logs (user_id, endpoint, method) VALUES (?, ?, ?)',
                [user.id, 'AUTH LOGIN', 'POST']
            );

            // Session management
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

    /**
     * @swagger
     * /auth/logout:
     *   post:
     *     summary: Log out and destroy session
     *     tags: [Auth]
     *     responses:
     *       200:
     *         description: Logged out successfully
     *       500:
     *         description: Could not log out
     */
    logout: async (req, res) => {
        req.session.destroy((err) => {
            if (err) {
                return res.status(500).json({ success: false, message: 'Could not log out.' });
            }
            res.clearCookie('connect.sid'); // Clear session cookie
            res.json({ success: true, message: 'Logged out successfully.' });
        });
    },

    /**
     * @swagger
     * /auth/verify:
     *   post:
     *     summary: Verify email address using token
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [token]
     *             properties:
     *               token: { type: string, description: 'The verification token sent via email' }
     *     responses:
     *       200:
     *         description: Account verified successfully
     *       400:
     *         description: Invalid or expired token
     */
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
                return res.status(400).json({ success: false, message: 'Verification token has expired. Please request a new one.' });
            }

            // Mark user verified (single use token clear out)
            await db.execute(
                'UPDATE users SET is_verified = 1, verification_token = NULL, verification_expiry = NULL WHERE id = ?',
                [user.id]
            );

            // Create empty profile on verification
            await db.execute('INSERT IGNORE INTO profiles (user_id) VALUES (?)', [user.id]).catch(()=>null);

            res.json({ success: true, message: 'Account verified successfully.' });
        } catch (err) {
            console.error('Verify error:', err);
            res.status(500).json({ success: false, message: 'Something went wrong during verification.' });
        }
    },

    /**
     * @swagger
     * /auth/resend_verification:
     *   post:
     *     summary: Resend email verification link
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [email]
     *             properties:
     *               email: { type: string, example: 'jane@uow.ac.uk' }
     *     responses:
     *       200:
     *         description: If the email exists and is unverified, a new link has been sent
     */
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

    /**
     * @swagger
     * /auth/forgot_password:
     *   post:
     *     summary: Request a password reset link
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [email]
     *             properties:
     *               email: { type: string, example: 'jane@uow.ac.uk' }
     *     responses:
     *       200:
     *         description: If the email exists, a reset link has been sent (prevents enumeration)
     */
    forgotPassword: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { email } = req.body;

        try {
            const [users] = await db.execute('SELECT id, name FROM users WHERE email = ?', [email]);

            // Enumeration attack prevention: always return success
            if (users.length === 0) {
                return res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
            }

            const rawToken = crypto.randomBytes(16).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1h

            await db.execute(
                'UPDATE users SET reset_token = ?, reset_expiry = ? WHERE id = ?',
                [tokenHash, expiry, users[0].id]
            );

            await sendPasswordResetEmail(email, users[0].name, rawToken);

            res.json({ 
                success: true,
                message: 'If that email exists, a reset link has been sent.'
            });
        } catch (err) {
            console.error('Forgot password error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    },

    /**
     * @swagger
     * /auth/reset_password:
     *   post:
     *     summary: Reset password using token
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [token, password]
     *             properties:
     *               token: { type: string, description: 'The reset token received via email' }
     *               password: { type: string, description: 'New password (min 8 chars, 1 uppercase, 1 number)' }
     *     responses:
     *       200:
     *         description: Password reset successfully
     *       400:
     *         description: Invalid or expired reset token
     */
    resetPassword: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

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
                return res.status(400).json({ success: false, message: 'Reset token has expired. Please request a new one.' });
            }

            const hashedPassword = await bcrypt.hash(password, 12);
            await db.execute(
                'UPDATE users SET password = ?, reset_token = NULL, reset_expiry = NULL WHERE id = ?',
                [hashedPassword, users[0].id]
            );

            res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
        } catch (err) {
            console.error('Reset password error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    }
};

module.exports = AuthController;
