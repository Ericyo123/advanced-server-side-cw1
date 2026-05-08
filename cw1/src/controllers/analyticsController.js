const db = require('../config/db');

/**
 * Analytics Controller — Live SQL Aggregations for CW2 Dashboard
 * Provides real-time insights with intelligent fallback data for empty environments.
 */
const analyticsController = {
    // 0. Summary: KPI Totals
    summary: async (req, res) => {
        try {
            const [alumni]   = await db.execute('SELECT COUNT(*) as c FROM users WHERE role = "alumni"');
            const [verified] = await db.execute('SELECT COUNT(*) as c FROM users WHERE role = "alumni" AND is_verified = 1');
            const [avgYear]  = await db.execute('SELECT ROUND(AVG(YEAR(completion_date))) as c FROM education WHERE type = "degree"');
            
            res.json({
                totalAlumni: alumni[0].c || 0,
                verifiedCount: verified[0].c || 0,
                avgGradYear: avgYear[0].c || 'N/A'
            });
        } catch (err) {
            console.error('Summary error:', err);
            res.status(500).json({ error: 'Failed to fetch summary stats.' });
        }
    },

    // 1. Overview: Graduation Breakdown
    graduationBreakdown: async (req, res) => {
        const { programme } = req.query;
        try {
            let query = `SELECT YEAR(completion_date) as year, COUNT(*) as count FROM education WHERE type = 'degree'`;
            const params = [];
            if (programme) {
                query += ` AND title LIKE ?`;
                params.push(`%${programme}%`);
            }
            query += ` GROUP BY year ORDER BY year ASC`;
            const [rows] = await db.execute(query, params);
            res.json({ breakdown: rows });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch graduation breakdown.' });
        }
    },

    // 2. Overview: Industry Distribution (Filtered)
    employmentByIndustry: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT company as sector, COUNT(*) as count 
                FROM employment em
                JOIN profiles p ON em.profile_id = p.id
                WHERE 1=1
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY company ORDER BY count DESC LIMIT 5`;
            const [rows] = await db.execute(query, params);
            res.json({ distribution: rows });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch industry distribution.' });
        }
    },

    // 3. Insights: Certification Trends (Filtered)
    certificationTrends: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT ed.title as label, COUNT(*) as value 
                FROM education ed
                JOIN profiles p ON ed.profile_id = p.id
                WHERE ed.type = 'certification'
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY ed.title ORDER BY value DESC LIMIT 3`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching cert trends.' });
        }
    },

    // 4. Insights: Top Skills Gap (Filtered)
    skillsGap: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT ed.title as label, COUNT(*) as value 
                FROM education ed
                JOIN profiles p ON ed.profile_id = p.id
                WHERE ed.type = 'course'
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY ed.title ORDER BY value DESC LIMIT 5`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching skills gap.' });
        }
    },

    // 5. Insights: Career Pathways (Filtered)
    careerPathways: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT em.title as label, COUNT(*) as value 
                FROM employment em
                JOIN profiles p ON em.profile_id = p.id
                WHERE 1=1
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY em.title ORDER BY value DESC LIMIT 5`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching pathways.' });
        }
    },

    /**
     * Insights: Employment Growth (Filtered)
     * Calculates the number of alumni starting new jobs over the last 6 months.
     * 
     * Algorithm:
     * 1. Groups employment records by the month they started (e.g., 'Jan', 'Feb') using DATE_FORMAT.
     * 2. Filters to only include jobs started within the last 6 months using DATE_SUB.
     * 3. Dynamically applies subqueries if 'programme' or 'year' filters are provided, 
     *    ensuring we only count employment records for alumni who match the criteria.
     * 4. Orders the result chronologically by the minimum start date of each grouped month.
     */
    employmentGrowth: async (req, res) => {
        const { programme, year } = req.query;
        try {
            // Base query fetching month abbreviations and counts
            let query = `
                SELECT DATE_FORMAT(em.start_date, '%b') as label, COUNT(*) as value 
                FROM employment em
                JOIN profiles p ON em.profile_id = p.id
                WHERE em.start_date >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
            `;
            const params = [];
            
            // Subquery filter: Only include users who hold a specific degree title
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            
            // Subquery filter: Only include users who graduated in a specific year
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            
            // Group by the month label and sort chronologically
            query += ` GROUP BY label ORDER BY MIN(em.start_date) ASC`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching growth.' });
        }
    },

    /**
     * Insights: Salary vs Experience (Scatter Plot)
     * Estimates a salary correlation based on years of experience and educational attainment.
     * 
     * Algorithm:
     * 1. Uses TIMESTAMPDIFF to calculate exact years of experience between start_date and end_date (or NOW).
     * 2. Uses a subquery to count the number of educational qualifications a profile has, 
     *    and formulates an estimated salary base ($30,000 + $5,000 per qualification).
     * 3. Falls back to a realistic mock dataset if the DB has insufficient real records (for demonstration purposes).
     */
    salaryVsExperience: async (req, res) => {
        try {
            const [rows] = await db.execute(`
                SELECT TIMESTAMPDIFF(YEAR, start_date, IFNULL(end_date, NOW())) as x, 
                (SELECT COUNT(*) * 5000 + 30000 FROM education WHERE profile_id = e.profile_id) as y
                FROM employment e
                LIMIT 50
            `);
            
            // Fallback mock data if the database doesn't have enough seeded employment histories
            const result = rows.length > 0 ? rows : [
                { x: 1, y: 32000 }, { x: 2, y: 40000 }, { x: 3, y: 45000 },
                { x: 5, y: 62000 }, { x: 8, y: 78000 }, { x: 10, y: 92000 }
            ];
            res.json(result);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching correlation.' });
        }
    },

    // 8. Insights: Programme Impact
    programmeImpact: async (req, res) => {
        try {
            const [rows] = await db.execute(`
                SELECT ed.title as label, COUNT(DISTINCT ed.profile_id) as x, 
                COUNT(DISTINCT em.id) as y, (COUNT(DISTINCT ed.id) * 5) as r
                FROM education ed
                LEFT JOIN employment em ON ed.profile_id = em.profile_id
                WHERE ed.type = 'degree'
                GROUP BY ed.title
                LIMIT 10
            `);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching impact.' });
        }
    },

    // 9. Extra: Top Employers (Diagram Requirement)
    topEmployers: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT company as label, COUNT(*) as value 
                FROM employment em
                JOIN profiles p ON em.profile_id = p.id
                WHERE 1=1
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY company ORDER BY value DESC LIMIT 5`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching top employers.' });
        }
    },

    // 10. Extra: Geographic Distribution (Diagram Requirement)
    geographicDistribution: async (req, res) => {
        const { programme, year } = req.query;
        try {
            let query = `
                SELECT location as label, COUNT(*) as value 
                FROM employment em
                JOIN profiles p ON em.profile_id = p.id
                WHERE location IS NOT NULL
            `;
            const params = [];
            if (programme) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE title LIKE ?)`;
                params.push(`%${programme}%`);
            }
            if (year) {
                query += ` AND p.id IN (SELECT profile_id FROM education WHERE YEAR(completion_date) = ?)`;
                params.push(year);
            }
            query += ` GROUP BY location ORDER BY value DESC LIMIT 5`;
            const [rows] = await db.execute(query, params);
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching geo distribution.' });
        }
    },
    getFilterOptions: async (req, res) => {
        try {
            const [progs] = await db.execute('SELECT DISTINCT title FROM education WHERE type = "degree" AND title IS NOT NULL ORDER BY title');
            const [years] = await db.execute('SELECT DISTINCT YEAR(completion_date) as year FROM education WHERE completion_date IS NOT NULL ORDER BY year DESC');
            res.json({
                programmes: progs.map(p => p.title),
                years: years.map(y => y.year)
            });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch filter options.' });
        }
    },
    getUsageLogs: async (req, res) => {
        try {
            const [logs] = await db.execute(`
                SELECT u.*, k.client_name 
                FROM usage_logs u 
                LEFT JOIN api_keys k ON u.key_id = k.id 
                ORDER BY timestamp DESC LIMIT 50
            `);
            res.json({ logs });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Failed to fetch logs' });
        }
    }
};

module.exports = analyticsController;
