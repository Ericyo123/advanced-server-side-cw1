const db = require('../config/db');

/**
 * Analytics Service — Business logic for data aggregation.
 * Separates query/aggregation logic from controllers (Architecture marks).
 */
const AnalyticsService = {

    /**
     * Certification trends grouped by year.
     * Shows adoption rates for Docker, Kubernetes, Cloud, etc. over time.
     */
    getCertificationTrends: async (filters = {}) => {
        let whereClause = "WHERE e.type = 'certification'";
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }
        if (filters.year_from) {
            whereClause += ' AND YEAR(e.completion_date) >= ?';
            params.push(parseInt(filters.year_from));
        }
        if (filters.year_to) {
            whereClause += ' AND YEAR(e.completion_date) <= ?';
            params.push(parseInt(filters.year_to));
        }

        const [rows] = await db.execute(
            `SELECT YEAR(e.completion_date) AS year, e.title, COUNT(*) AS count
             FROM education e
             JOIN profiles p ON e.profile_id = p.id
             JOIN users u ON p.user_id = u.id
             ${whereClause}
             AND e.completion_date IS NOT NULL
             GROUP BY YEAR(e.completion_date), e.title
             ORDER BY year ASC, count DESC`,
            params
        );
        return rows;
    },

    /**
     * Industry sector distribution across all alumni.
     */
    getIndustryDistribution: async (filters = {}) => {
        let whereClause = 'WHERE u.industry_sector IS NOT NULL';
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }
        if (filters.year_from) {
            whereClause += ' AND u.graduation_year >= ?';
            params.push(parseInt(filters.year_from));
        }
        if (filters.year_to) {
            whereClause += ' AND u.graduation_year <= ?';
            params.push(parseInt(filters.year_to));
        }

        const [rows] = await db.execute(
            `SELECT u.industry_sector, COUNT(*) AS count
             FROM users u
             ${whereClause}
             GROUP BY u.industry_sector
             ORDER BY count DESC`,
            params
        );
        return rows;
    },

    /**
     * Career pathway analysis — maps programmes to industries.
     */
    getCareerPathways: async (filters = {}) => {
        let whereClause = 'WHERE u.programme IS NOT NULL AND u.industry_sector IS NOT NULL';
        const params = [];

        if (filters.year_from) {
            whereClause += ' AND u.graduation_year >= ?';
            params.push(parseInt(filters.year_from));
        }
        if (filters.year_to) {
            whereClause += ' AND u.graduation_year <= ?';
            params.push(parseInt(filters.year_to));
        }

        const [rows] = await db.execute(
            `SELECT u.programme, u.industry_sector, COUNT(*) AS count
             FROM users u
             ${whereClause}
             GROUP BY u.programme, u.industry_sector
             ORDER BY count DESC`,
            params
        );
        return rows;
    },

    /**
     * Graduation year breakdown — alumni counts per cohort.
     */
    getGraduationBreakdown: async (filters = {}) => {
        let whereClause = 'WHERE u.graduation_year IS NOT NULL';
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }
        if (filters.industry) {
            whereClause += ' AND u.industry_sector = ?';
            params.push(filters.industry);
        }

        const [rows] = await db.execute(
            `SELECT u.graduation_year AS year, COUNT(*) AS count
             FROM users u
             ${whereClause}
             GROUP BY u.graduation_year
             ORDER BY year ASC`,
            params
        );
        return rows;
    },

    /**
     * Programme vs Industry cross-tabulation.
     */
    getProgrammeIndustry: async (filters = {}) => {
        let whereClause = 'WHERE u.programme IS NOT NULL AND u.industry_sector IS NOT NULL';
        const params = [];

        if (filters.year_from) {
            whereClause += ' AND u.graduation_year >= ?';
            params.push(parseInt(filters.year_from));
        }
        if (filters.year_to) {
            whereClause += ' AND u.graduation_year <= ?';
            params.push(parseInt(filters.year_to));
        }

        const [rows] = await db.execute(
            `SELECT u.programme, u.industry_sector, COUNT(*) AS count
             FROM users u
             ${whereClause}
             GROUP BY u.programme, u.industry_sector
             ORDER BY u.programme, count DESC`,
            params
        );
        return rows;
    },

    /**
     * Top skills/certifications — most popular across all alumni.
     */
    getTopSkills: async (filters = {}) => {
        let whereClause = "WHERE e.type IN ('certification', 'course')";
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }
        if (filters.industry) {
            whereClause += ' AND u.industry_sector = ?';
            params.push(filters.industry);
        }

        const [rows] = await db.execute(
            `SELECT e.title, e.type, COUNT(*) AS count
             FROM education e
             JOIN profiles p ON e.profile_id = p.id
             JOIN users u ON p.user_id = u.id
             ${whereClause}
             GROUP BY e.title, e.type
             ORDER BY count DESC
             LIMIT 15`,
            params
        );
        return rows;
    },

    /**
     * Professional development timeline — courses/certs over time.
     */
    getDevelopmentTimeline: async (filters = {}) => {
        let whereClause = "WHERE e.type IN ('certification', 'course') AND e.completion_date IS NOT NULL";
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }

        const [rows] = await db.execute(
            `SELECT DATE_FORMAT(e.completion_date, '%Y-%m') AS month, COUNT(*) AS count
             FROM education e
             JOIN profiles p ON e.profile_id = p.id
             JOIN users u ON p.user_id = u.id
             ${whereClause}
             GROUP BY month
             ORDER BY month ASC`,
            params
        );
        return rows;
    },

    /**
     * Employment growth — new jobs started per quarter.
     */
    getEmploymentGrowth: async (filters = {}) => {
        let whereClause = 'WHERE emp.start_date IS NOT NULL';
        const params = [];

        if (filters.programme) {
            whereClause += ' AND u.programme = ?';
            params.push(filters.programme);
        }
        if (filters.industry) {
            whereClause += ' AND u.industry_sector = ?';
            params.push(filters.industry);
        }

        const [rows] = await db.execute(
            `SELECT YEAR(emp.start_date) AS year, QUARTER(emp.start_date) AS quarter, COUNT(*) AS count
             FROM employment emp
             JOIN profiles p ON emp.profile_id = p.id
             JOIN users u ON p.user_id = u.id
             ${whereClause}
             GROUP BY year, quarter
             ORDER BY year ASC, quarter ASC`,
            params
        );
        return rows;
    },

    /**
     * Dashboard summary KPIs.
     */
    getDashboardSummary: async () => {
        const [totalAlumni] = await db.execute(
            "SELECT COUNT(*) AS count FROM users WHERE role = 'alumni'"
        );
        const [totalCerts] = await db.execute(
            "SELECT COUNT(*) AS count FROM education WHERE type = 'certification'"
        );
        const [topIndustry] = await db.execute(
            `SELECT industry_sector, COUNT(*) AS count FROM users 
             WHERE industry_sector IS NOT NULL 
             GROUP BY industry_sector ORDER BY count DESC LIMIT 1`
        );
        const [todayWinner] = await db.execute(
            `SELECT u.name, u.email, p.image_path, b.amount
             FROM bids b 
             JOIN users u ON b.user_id = u.id
             LEFT JOIN profiles p ON p.user_id = u.id
             WHERE b.status = 'won' 
             ORDER BY b.slot_date DESC LIMIT 1`
        );
        const [totalProgrammes] = await db.execute(
            'SELECT COUNT(DISTINCT programme) AS count FROM users WHERE programme IS NOT NULL'
        );

        return {
            total_alumni: totalAlumni[0].count,
            total_certifications: totalCerts[0].count,
            top_industry: topIndustry[0] || { industry_sector: 'N/A', count: 0 },
            featured_alumnus: todayWinner[0] || null,
            total_programmes: totalProgrammes[0].count,
        };
    },

    /**
     * Get distinct filter options for the frontend dropdowns.
     */
    getFilterOptions: async () => {
        const [programmes] = await db.execute(
            'SELECT DISTINCT programme FROM users WHERE programme IS NOT NULL ORDER BY programme'
        );
        const [industries] = await db.execute(
            'SELECT DISTINCT industry_sector FROM users WHERE industry_sector IS NOT NULL ORDER BY industry_sector'
        );
        const [years] = await db.execute(
            'SELECT DISTINCT graduation_year FROM users WHERE graduation_year IS NOT NULL ORDER BY graduation_year'
        );

        return {
            programmes: programmes.map(r => r.programme),
            industries: industries.map(r => r.industry_sector),
            graduation_years: years.map(r => r.graduation_year),
        };
    }
};

module.exports = AnalyticsService;
