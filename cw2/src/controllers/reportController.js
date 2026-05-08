const ExportService = require('../services/exportService');
const db = require('../config/db');
const { validationResult } = require('express-validator');

/**
 * @swagger
 * tags:
 *   name: Reports
 *   description: Data export (CSV/PDF) and saved filter presets
 */

const ReportController = {

    /**
     * @swagger
     * /reports/export/csv:
     *   get:
     *     summary: Export alumni data as CSV
     *     tags: [Reports]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: query
     *         name: programme
     *         schema: { type: string }
     *       - in: query
     *         name: year_from
     *         schema: { type: integer }
     *       - in: query
     *         name: year_to
     *         schema: { type: integer }
     *       - in: query
     *         name: industry
     *         schema: { type: string }
     *     responses:
     *       200:
     *         description: CSV file download
     *         content:
     *           text/csv: {}
     */
    exportCSV: async (req, res) => {
        try {
            const csv = await ExportService.generateCSV(req.query);
            
            const timestamp = new Date().toISOString().split('T')[0];
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename="alumni_report_${timestamp}.csv"`);
            res.send(csv);
        } catch (err) {
            console.error('CSV export error:', err);
            res.status(500).json({ error: 'Failed to generate CSV export.' });
        }
    },

    /**
     * @swagger
     * /reports/export/pdf:
     *   post:
     *     summary: Export alumni data as PDF report with charts
     *     tags: [Reports]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               filters: { type: object }
     *               charts: { type: array, items: { type: string }, description: 'Base64 chart images' }
     *     responses:
     *       200:
     *         description: PDF file download
     *         content:
     *           application/pdf: {}
     */
    exportPDF: async (req, res) => {
        try {
            // Receive filters and charts from POST body
            const { filters = {}, charts = [] } = req.body;
            const pdfBuffer = await ExportService.generatePDF(filters, charts);
            
            const timestamp = new Date().toISOString().split('T')[0];
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="alumni_report_${timestamp}.pdf"`);
            res.send(pdfBuffer);
        } catch (err) {
            console.error('PDF export error:', err);
            res.status(500).json({ error: 'Failed to generate PDF export.' });
        }
    },

    /**
     * @swagger
     * /reports/presets:
     *   post:
     *     summary: Save a filter preset
     *     tags: [Reports]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [name, filters]
     *             properties:
     *               name: { type: string, example: 'CS Grads 2023' }
     *               filters: { type: object }
     *     responses:
     *       201:
     *         description: Preset saved
     */
    savePreset: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { name, filters } = req.body;

        try {
            const [result] = await db.execute(
                'INSERT INTO filter_presets (user_id, name, filters) VALUES (?, ?, ?)',
                [req.user.id, name, JSON.stringify(filters)]
            );

            res.status(201).json({ 
                success: true, 
                message: 'Filter preset saved.',
                preset_id: result.insertId 
            });
        } catch (err) {
            console.error('Save preset error:', err);
            res.status(500).json({ error: 'Failed to save preset.' });
        }
    },

    /**
     * @swagger
     * /reports/presets:
     *   get:
     *     summary: List all saved filter presets
     *     tags: [Reports]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Array of presets
     */
    listPresets: async (req, res) => {
        try {
            const [presets] = await db.execute(
                'SELECT * FROM filter_presets WHERE user_id = ? ORDER BY created_at DESC',
                [req.user.id]
            );

            // Parse JSON filters
            const parsed = presets.map(p => ({
                ...p,
                filters: typeof p.filters === 'string' ? JSON.parse(p.filters) : p.filters
            }));

            res.json({ presets: parsed });
        } catch (err) {
            console.error('List presets error:', err);
            res.status(500).json({ error: 'Failed to fetch presets.' });
        }
    },

    /**
     * @swagger
     * /reports/presets/{id}:
     *   delete:
     *     summary: Delete a filter preset
     *     tags: [Reports]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *     responses:
     *       200:
     *         description: Preset deleted
     */
    deletePreset: async (req, res) => {
        try {
            const [result] = await db.execute(
                'DELETE FROM filter_presets WHERE id = ? AND user_id = ?',
                [req.params.id, req.user.id]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({ error: 'Preset not found.' });
            }

            res.json({ message: 'Preset deleted.' });
        } catch (err) {
            console.error('Delete preset error:', err);
            res.status(500).json({ error: 'Failed to delete preset.' });
        }
    }
};

module.exports = ReportController;
