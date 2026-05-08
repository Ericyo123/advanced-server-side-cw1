const db = require('../config/db');
const crypto = require('crypto');
const { validationResult } = require('express-validator');

/**
 * @swagger
 * tags:
 *   name: Developer
 *   description: API key management with granular scoping, usage logs, and audit trail
 */

const StatsController = {
    /**
     * @swagger
     * /stats/keys:
     *   get:
     *     summary: Get all your API keys
     *     tags: [Developer]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: API keys list
     */
    keys: async (req, res) => {
        try {
            const [keys] = await db.execute(
                'SELECT id, name, scope, token_prefix, revoked, created_at, expires_at, last_used_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
                [req.user.id]
            );
            res.json({ my_keys: keys });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch API keys.' });
        }
    },

    /**
     * @swagger
     * /stats/usage:
     *   get:
     *     summary: View platform-wide security audit logs
     *     tags: [Developer]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Recent audit logs
     */
    usage: async (req, res) => {
        try {
            const [usage] = await db.execute(
                `SELECT ul.*, ak.name as key_name, ak.scope as key_scope, u.email as user_email, u.name as user_name
                 FROM usage_logs ul 
                 JOIN users u ON ul.user_id = u.id
                 LEFT JOIN api_keys ak ON ul.key_id = ak.id 
                 ORDER BY ul.timestamp DESC LIMIT 200`
            );
            res.json({ recent_activity: usage });
        } catch (err) {
            console.error('Usage Fetch error:', err);
            res.status(500).json({ error: 'Failed to fetch usage logs.' });
        }
    },

    /**
     * @swagger
     * /auth/revoke:
     *   post:
     *     summary: Revoke an API key
     *     tags: [Developer]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [key_id]
     *             properties:
     *               key_id: { type: integer }
     *     responses:
     *       200:
     *         description: Key revoked
     */
    revoke: async (req, res) => {
        const { key_id } = req.body;
        if (!key_id) return res.status(400).json({ error: 'Key ID required.' });

        try {
            await db.execute('UPDATE api_keys SET revoked = 1 WHERE id = ? AND user_id = ?', [key_id, req.user.id]);
            res.json({ message: 'API key revoked successfully.' });
        } catch (err) {
            res.status(500).json({ error: 'Failed to revoke API key.' });
        }
    },

    /**
     * @swagger
     * /stats/generate:
     *   post:
     *     summary: Generate a new API key with optional scope
     *     description: Creates a new API key. Specify scope for granular permissions. Default is 'full'.
     *     tags: [Developer]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [name]
     *             properties:
     *               name: { type: string, example: 'Mobile App' }
     *               scope: { type: string, enum: ['full', 'read:alumni', 'read:analytics', 'read:donations', 'read:alumni_of_day'], default: 'full' }
     *     responses:
     *       201:
     *         description: API key generated — copy immediately
     */
    generate: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { name, scope } = req.body;
        if (!name) return res.status(400).json({ error: 'Key name is required.' });

        const finalScope = scope || 'full';

        try {
            const rawToken = crypto.randomBytes(32).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const prefix = rawToken.substring(0, 8);
            
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 90);

            const [result] = await db.execute(
                'INSERT INTO api_keys (user_id, token_hash, name, token_prefix, scope, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
                [req.user.id, tokenHash, name, prefix, finalScope, expiresAt]
            );

            res.status(201).json({
                message: 'API key generated successfully.',
                key: rawToken,
                name: name,
                scope: finalScope,
                id: result.insertId,
                expires_at: expiresAt,
                note: 'Copy this key now. You will not see it again.'
            });
        } catch (err) {
            console.error('Key Gen Error:', err);
            res.status(500).json({ error: 'Failed to generate API key.' });
        }
    }
};

module.exports = StatsController;
