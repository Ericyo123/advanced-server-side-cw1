const db = require('../config/db');

const AlumniController = {
    featured: async (req, res) => {
        const today = new Date().toISOString().split('T')[0];
        try {
            const [winners] = await db.execute(
                'SELECT * FROM bids WHERE slot_date = ? AND status = "won"',
                [today]
            );

            if (winners.length > 0) {
                const winner = winners[0];
                const [profiles] = await db.execute(
                    'SELECT p.*, u.name, u.email FROM profiles p JOIN users u ON p.user_id = u.id WHERE p.user_id = ?', 
                    [winner.user_id]
                );
                const profile = profiles[0] || null;

                if (profile) {
                    const [education] = await db.execute('SELECT * FROM education WHERE profile_id = ?', [profile.id]);
                    const [employment] = await db.execute('SELECT * FROM employment WHERE profile_id = ?', [profile.id]);
                    
                    profile.education = {
                        degrees: education.filter(e => e.type === 'degree'),
                        certifications: education.filter(e => e.type === 'certification'),
                        licences: education.filter(e => e.type === 'licence'),
                        courses: education.filter(e => e.type === 'course')
                    };
                    
                    profile.employment = employment;
                    
                    if (profile.image_path) {
                        profile.image_url = `/uploads/${profile.image_path}`;
                    }
                }

                res.json({
                    status: 'success',
                    date: today,
                    featured_alumnus: profile
                });
            } else {
                res.json({ status: 'no_winner', message: 'No featured alumnus selected for today.' });
            }
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch featured alumnus.' });
        }
    },

    list: async (req, res) => {
        try {
            const page   = parseInt(req.query.page)  || 1;
            const limit  = parseInt(req.query.limit) || 20;
            const offset = (page - 1) * limit;

            const { programme, gradYear, industry } = req.query;

            const conditions = ['u.is_verified = 1'];
            const params     = [];

            if (programme || gradYear) {
                let subQuery = 'SELECT profile_id FROM education WHERE 1=1';
                if (programme) {
                    subQuery += ' AND title LIKE ?';
                    params.push(`%${programme}%`);
                }
                if (gradYear) {
                    subQuery += ' AND YEAR(completion_date) = ?';
                    params.push(parseInt(gradYear));
                }
                conditions.push(`p.id IN (${subQuery})`);
            }
            if (industry) {
                conditions.push('p.id IN (SELECT profile_id FROM employment WHERE title LIKE ?)');
                params.push(`%${industry}%`);
            }

            const where = 'WHERE ' + conditions.join(' AND ');

            const [alumni] = await db.execute(
                `SELECT p.id, u.name, u.email, p.bio, p.image_path,
                 (SELECT title FROM education WHERE profile_id = p.id AND type = 'degree' ORDER BY completion_date DESC LIMIT 1) as programme
                 FROM profiles p
                 JOIN users u ON p.user_id = u.id
                 ${where}
                 LIMIT ${limit} OFFSET ${offset}`,
                params
            );

            const [countRows] = await db.execute(
                `SELECT COUNT(*) AS total
                 FROM profiles p
                 JOIN users u ON p.user_id = u.id
                 ${where}`,
                params
            );
            const total = countRows[0].total;

            res.json({
                success: true,
                alumni,
                pagination: { page, limit, total, pages: Math.ceil(total / limit) },
            });

        } catch (err) {
            console.error('List alumni error:', err);
            res.status(500).json({ success: false, message: 'Server error.' });
        }
    },
    getAlumniOfDay: async (req, res) => {
        // This is a scoped version for the mobile AR app
        return AlumniController.featured(req, res);
    }
};

module.exports = AlumniController;
