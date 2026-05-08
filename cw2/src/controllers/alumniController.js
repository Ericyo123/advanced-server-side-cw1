const db = require('../config/db');

/**
 * @swagger
 * tags:
 *   name: Alumni
 *   description: Featured alumni and alumni directory
 */

const AlumniController = {
    /**
     * @swagger
     * /featured:
     *   get:
     *     summary: Get the current "Alumni of the Day"
     *     tags: [Alumni]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Featured alumnus profile
     */
    featured: async (req, res) => {
        try {
            const axios = require('axios');
            const response = await axios.get(`${process.env.CW1_API_BASE}/featured`, {
                headers: { 'Authorization': `Bearer ${process.env.CW1_API_KEY}` }
            });
            res.json(response.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            console.error('Featured proxy error:', err.message);
            res.status(status).json({ 
                error: 'Failed to fetch featured alumnus.',
                message: err.response ? err.response.data.message : err.message
            });
        }
    },

    /**
     * @swagger
     * /alumni:
     *   get:
     *     summary: List all alumni (filterable directory)
     *     tags: [Alumni]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: query
     *         name: programme
     *         schema: { type: string }
     *       - in: query
     *         name: industry
     *         schema: { type: string }
     *       - in: query
     *         name: year
     *         schema: { type: integer }
     *       - in: query
     *         name: search
     *         schema: { type: string }
     *     responses:
     *       200:
     *         description: Array of alumni
     */
    list: async (req, res) => {
        try {
            const axios = require('axios');
            const { programme, gradYear, industry } = req.query;
            
            // Proxy to CW1 Backend which has the advanced SQL logic for education/employment filtering
            const response = await axios.get(`${process.env.CW1_API_BASE}/alumni`, {
                params: { programme, gradYear, industry },
                headers: { 'Authorization': `Bearer ${process.env.CW1_API_KEY}` }
            });

            res.json(response.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            console.error('Alumni list proxy error:', err.message);
            res.status(status).json({ 
                error: 'Failed to fetch alumni from core server.',
                message: err.response ? err.response.data.message : err.message
            });
        }
    }
};

module.exports = AlumniController;
