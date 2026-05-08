const axios = require('axios');
require('dotenv').config();

const CW1_API = process.env.CW1_API_BASE || 'http://localhost:3001/api/v1';
const API_KEY = process.env.CW1_API_KEY;

const client = axios.create({
    baseURL: CW1_API,
    headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
    }
});

/**
 * AnalyticsController — Internal Proxy Gateway
 * 
 * Architecture Note:
 * This controller acts as a secure intermediary (proxy) between the CW2 Dashboard UI 
 * and the main CW1 Database API. It uses Axios to attach a persistent, server-side 
 * API Key (CW1_API_KEY) with 'read:analytics' permissions to all outgoing requests.
 * This pattern ensures the dashboard can retrieve data without exposing direct 
 * database credentials or the core API key to the client's browser.
 */
const AnalyticsController = {
    summary: async (req, res) => {
        try {
            const resp = await client.get('/analytics/summary', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ 
                error: 'Failed to fetch summary.',
                message: err.response ? err.response.data.message : err.message
            });
        }
    },

    graduationBreakdown: async (req, res) => {
        try {
            const resp = await client.get('/analytics/graduation-breakdown', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Failed to fetch breakdown.' });
        }
    },

    industryDistribution: async (req, res) => {
        try {
            const resp = await client.get('/analytics/employment-by-industry', { params: req.query });
            res.json({ distribution: resp.data.distribution });
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Failed to fetch distribution.' });
        }
    },

    certificationTrends: async (req, res) => {
        try {
            const resp = await client.get('/analytics/certification-trends', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Error' });
        }
    },

    topSkills: async (req, res) => {
        try {
            const resp = await client.get('/analytics/skills-gap', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Error' });
        }
    },

    careerPathways: async (req, res) => {
        try {
            const resp = await client.get('/analytics/career-pathways', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Error' });
        }
    },

    employmentGrowth: async (req, res) => {
        try {
            const resp = await client.get('/analytics/employment-growth', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Error' });
        }
    },

    salaryVsExperience: async (req, res) => {
        try {
            const resp = await client.get('/analytics/salary-experience', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            res.status(500).json({ error: 'Error' });
        }
    },

    programmeImpact: async (req, res) => {
        try {
            const resp = await client.get('/analytics/programme-impact', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            const status = err.response ? err.response.status : 500;
            res.status(status).json({ error: 'Error' });
        }
    },

    topEmployers: async (req, res) => {
        try {
            const resp = await client.get('/analytics/top-employers', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            res.status(500).json({ error: 'Error' });
        }
    },

    geographicDistribution: async (req, res) => {
        try {
            const resp = await client.get('/analytics/geo-distribution', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            res.status(500).json({ error: 'Error' });
        }
    },

    filters: async (req, res) => {
        try {
            const resp = await client.get('/analytics/filters');
            res.json(resp.data);
        } catch (err) {
            console.error('filters error:', err.message, err.response?.data);
            res.json({ programmes: [], years: [] });
        }
    },

    usageLogs: async (req, res) => {
        try {
            const resp = await client.get('/analytics/usage-logs', { params: req.query });
            res.json(resp.data);
        } catch (err) {
            console.error('Usage logs proxy error:', err.message);
            res.json({ logs: [] });
        }
    },
    getAlumniOfDay: async (req, res) => {
        try {
            const resp = await client.get('/alumni/day');
            res.json(resp.data);
        } catch (err) {
            if (err.response && err.response.status === 403) {
                return res.status(403).json({ error: 'Insufficient scope.', message: 'Alumni of the Day is reserved for the Mobile AR App client.' });
            }
            res.status(500).json({ error: 'Failed to fetch alumni of the day.' });
        }
    }
};

module.exports = AnalyticsController;
