const db = require('../config/db');
const crypto = require('crypto');

/**
 * @swagger
 * tags:
 *   name: Developer
 *   description: API key management, usage statistics, and platform-wide security audit logs
 */

const StatsController = {
    keys: async (req, res) => {
        try {
            const [keys] = await db.execute(
                'SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
                [req.user.id]
            );
            res.json({ my_keys: keys });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch API keys.' });
        }
    },

    usage: async (req, res) => {
        try {
            const [usage] = await db.execute(
                `SELECT ul.*, ak.name as key_name, u.email as user_email, u.name as user_name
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

    generate: async (req, res) => {
        const { name, permissions } = req.body;
        if (!name) return res.status(400).json({ error: 'Key name is required.' });

        try {
            const rawToken = crypto.randomBytes(32).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const prefix = rawToken.substring(0, 8);
            
            const allowed = ['read:alumni', 'read:analytics', 'read:alumni_of_day'];
            const finalPerms = Array.isArray(permissions)
                ? permissions.filter(p => allowed.includes(p))
                : ['read:alumni'];

            // Set default expiry to 90 days from now
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 90);

            const [result] = await db.execute(
                'INSERT INTO api_keys (user_id, token_hash, name, token_prefix, permissions, scope, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [req.user.id, tokenHash, name, prefix, JSON.stringify(finalPerms), 'scoped', expiresAt]
            );

            res.status(201).json({
                success: true,
                message: 'API key generated successfully.',
                key: rawToken,
                name: name,
                permissions: finalPerms,
                id: result.insertId,
                note: 'Please copy this key now. You will not be able to see it again.'
            });
        } catch (err) {
            console.error('Key Gen Error:', err);
            res.status(500).json({ error: 'Failed to generate API key.' });
        }
    }
};

module.exports = StatsController;
