const jwt = require('jsonwebtoken');
const db = require('../config/db');
const crypto = require('crypto');
require('dotenv').config();

/**
 * Core authentication middleware.
 * Supports both JWT tokens (short-lived sessions) and persistent API keys.
 * For API keys, also extracts the scope for downstream scopeGuard checks.
 */
const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        
        // 1. Validate Header Presence
        if (!authHeader) {
            return res.status(401).json({ 
                error: 'Authorization header missing.', 
                message: 'Please provide a Bearer token in the Authorization header.' 
            });
        }

        // 2. Validate Bearer Format (Case-Insensitive)
        if (!authHeader.toLowerCase().startsWith('bearer ')) {
            return res.status(401).json({ 
                error: 'Invalid Authorization format.',
                message: 'Format must be: Bearer <token>' 
            });
        }

        // 3. Extract and Clean Token
        const parts = authHeader.split(/\s+/);
        if (parts.length < 2) {
            return res.status(401).json({ error: 'Token missing.' });
        }
        const token = parts[1].trim();

        // 4. Try JWT validation first (short-term sessions)
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            
            const [rows] = await db.execute('SELECT id, email, role, is_verified FROM users WHERE id = ?', [decoded.id]);
            if (rows.length === 0) {
              return res.status(401).json({ error: 'User no longer exists.' });
            }

            req.user = rows[0];
            req.token_type = 'jwt';
            req.key_scope = 'full'; // JWT always has full access

            // Log Access
            await db.execute(
                'INSERT INTO usage_logs (user_id, endpoint, method, ip_address) VALUES (?, ?, ?, ?)',
                [req.user.id, `${req.method} ${req.path}`, req.method, req.ip]
            );

            return next();
        } catch (jwtErr) {
            // 5. If JWT fails, check for persistent API keys (secure hash check)
            const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

            const [keys] = await db.execute(
                `SELECT ak.*, u.role, u.is_verified 
                 FROM api_keys ak 
                 JOIN users u ON ak.user_id = u.id 
                 WHERE ak.token_hash = ? AND ak.revoked = 0 
                 AND (ak.expires_at IS NULL OR ak.expires_at > NOW())`,
                [tokenHash]
            );
            
            if (keys.length > 0) {
                req.user = { id: keys[0].user_id, role: keys[0].role, is_verified: keys[0].is_verified };
                req.token_type = 'api_key';
                req.key_id = keys[0].id;
                
                // Extract actual permissions from the JSON column
                let perms = [];
                try {
                    const raw = keys[0].permissions;
                    perms = typeof raw === 'string' ? JSON.parse(raw) : (raw || []);
                } catch (e) {
                    perms = [];
                }
                
                req.key_scope = perms.length > 0 ? perms.join(',') : 'none'; 

                await db.execute('UPDATE api_keys SET last_used_at = NOW() WHERE id = ?', [keys[0].id]);

                // Log Access via API Key
                await db.execute(
                    'INSERT INTO usage_logs (user_id, key_id, endpoint, method, ip_address) VALUES (?, ?, ?, ?, ?)',
                    [keys[0].user_id, keys[0].id, `${req.method} ${req.path}`, req.method, req.ip]
                );
                
                return next();
            }

            // If we reach here, the token was provided but is not valid
            return res.status(401).json({ 
                error: 'Invalid or revoked token.',
                message: 'Your token is either expired, revoked, or incorrectly formatted.'
            });
        }
    } catch (err) {
        console.error("Auth Middleware Error:", err);
        return res.status(500).json({ error: 'Authentication internal server error.' });
    }
};

/**
 * Middleware to restrict access to specific roles
 * @param {string[]} roles
 */
const authorize = (roles = []) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required.' });
        }

        if (roles.length && !roles.includes(req.user.role)) {
            return res.status(403).json({ error: `Access forbidden: ${req.user.role} role does not have permission.` });
        }

        next();
    };
};

module.exports = { authMiddleware, authorize };
