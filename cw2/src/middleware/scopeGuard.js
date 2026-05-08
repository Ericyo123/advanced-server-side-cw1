/**
 * Granular API Key Scope Enforcement Middleware
 * 
 * Scopes:
 *   - 'full'              → Access everything (default for JWT sessions)
 *   - 'read:alumni'       → /alumni/*, /profiles/*, /featured
 *   - 'read:analytics'    → /analytics/*
 *   - 'read:donations'    → /donations/*
 *   - 'read:alumni_of_day'→ /featured only
 *
 * JWT tokens always get 'full' scope. API keys can have restricted scopes.
 * If an API key tries to access a resource outside its scope, it gets 403.
 */
const scopeGuard = (requiredScope) => {
    return (req, res, next) => {
        // JWT tokens always have full access — scopes only apply to API keys
        if (req.token_type === 'jwt') {
            return next();
        }

        const keyScope = req.key_scope || 'full';

        // 'full' scope grants access to everything
        if (keyScope === 'full') {
            return next();
        }

        // Check if the key's scope matches the required scope
        // Support comma-separated scopes (e.g. "read:alumni,read:analytics")
        const grantedScopes = keyScope.split(',').map(s => s.trim());

        if (grantedScopes.includes(requiredScope)) {
            return next();
        }

        // Scope mismatch — return 403
        return res.status(403).json({
            error: 'Insufficient scope.',
            message: `This API key does not have the '${requiredScope}' permission.`,
            required_scope: requiredScope,
            current_scope: keyScope,
            hint: 'Generate a new API key with the required scope, or use a JWT token for full access.'
        });
    };
};

module.exports = { scopeGuard };
