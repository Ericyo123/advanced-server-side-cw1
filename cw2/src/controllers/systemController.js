const axios = require('axios');
require('dotenv').config();

const SystemController = {
    status: async (req, res) => {
        try {
            // Call CW1's /auth/me using the server-side API key to see what we can do
            const response = await axios.get(`${process.env.CW1_API_BASE}/auth/me`, {
                headers: { 'Authorization': `Bearer ${process.env.CW1_API_KEY}` }
            });

            // The scope comes from CW1 (e.g. "read:alumni,read:analytics")
            const scope = response.data.scope || 'none';
            const permissions = scope === 'full' 
                ? ['read:alumni', 'read:analytics', 'read:alumni_of_day'] 
                : scope.split(',').filter(s => s !== 'none' && s !== '');

            res.json({
                success: true,
                system: 'Analytical Dashboard',
                permissions: permissions,
                connection: 'Connected to Core API'
            });
        } catch (err) {
            console.error('System Status Check Failed:', err.message);
            res.status(500).json({ 
                success: false, 
                error: 'Could not verify system permissions.',
                permissions: [] 
            });
        }
    }
};

module.exports = SystemController;
