const jwt = require('jsonwebtoken');
const db = require('../config/db');
const crypto = require('crypto');
require('dotenv').config();

const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        
        if (!authHeader) {
            return res.status(401).json({ 
                error: 'Authorization header missing.', 
                message: 'Please provide a Bearer token in the Authorization header.' 
            });
        }

        if (!authHeader.toLowerCase().startsWith('bearer ')) {
            return res.status(401).json({ 
                error: 'Invalid Authorization format.',
                message: 'Format must be: Bearer <token>' 
            });
        }

        const parts = authHeader.split(/\s+/);
        if (parts.length < 2) {
            return res.status(401).json({ error: 'Token missing.' });
        }
        const token = parts[1].trim();

        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            
            const [rows] = await db.execute('SELECT id, email, role, is_verified FROM users WHERE id = ?', [decoded.id]);
            if (rows.length === 0) {
              return res.status(401).json({ error: 'User no longer exists.' });
            }

            req.user = rows[0];
            req.token_type = 'jwt';
            req.apiToken = { permissions: ['read:alumni', 'read:analytics'] }; 

            await db.execute(
                'INSERT INTO usage_logs (user_id, endpoint, method, ip_address) VALUES (?, ?, ?, ?)',
                [req.user.id, `${req.method} ${req.path}`, req.method, req.ip]
            );

            return next();
        } catch (jwtErr) {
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
                const key = keys[0];
                req.user = { id: key.user_id, role: key.role, is_verified: key.is_verified };
                req.token_type = 'api_key';
                req.key_id = key.id;
                req.apiToken = { permissions: key.permissions };
                
                await db.execute('UPDATE api_keys SET last_used_at = NOW() WHERE id = ?', [key.id]);

                await db.execute(
                    'INSERT INTO usage_logs (user_id, key_id, endpoint, method, ip_address) VALUES (?, ?, ?, ?, ?)',
                    [key.user_id, key.id, `${req.method} ${req.path}`, req.method, req.ip]
                );
                
                return next();
            }

            console.log(`[Auth] Failed API Key check. Token: ${token.substring(0,8)}... Hash: ${tokenHash.substring(0,8)}...`);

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

const authorize = (roles = []) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Unauthorized role.', message: `Access restricted to: ${roles.join(', ')}` });
        }
        next();
    };
};

const requirePermission = (permission) => {
    return (req, res, next) => {
        if (!req.apiToken) {
            return res.status(403).json({ error: 'Forbidden', message: 'No API permissions found.' });
        }

        const raw = req.apiToken.permissions;
        let perms = [];
        try {
            perms = typeof raw === 'string' ? JSON.parse(raw) : (raw || []);
        } catch (e) {
            perms = [];
        }
        
        if (!perms.includes(permission)) {
            return res.status(403).json({
                success: false,
                message: `Forbidden. This token does not have the '${permission}' permission.`,
            });
        }
        next();
    };
};

module.exports = { authMiddleware, authorize, requirePermission };
