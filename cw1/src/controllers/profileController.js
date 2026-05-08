const db = require('../config/db');
const { validationResult } = require('express-validator');

/**
 * @swagger
 * tags:
 *   name: Profiles
 *   description: Alumni profile management including education and employment CRUD
 */

const ProfileController = {
    /**
     * @swagger
     * /profiles/me:
     *   get:
     *     summary: Get my full profile
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Profile data including education and employment arrays
     */
    getMe: async (req, res) => {
        try {
            const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [req.user.id]);
            if (users.length === 0) return res.status(404).json({ error: 'User not found' });

            const user = users[0];
            const [profiles] = await db.execute('SELECT * FROM profiles WHERE user_id = ?', [req.user.id]);

            let profile = profiles.length > 0 ? profiles[0] : { bio: '', linkedin_url: '', image_path: null };
            profile.name = user.name;
            profile.email = user.email;

            if (profile.id) {
                if (profile.image_path) {
                    profile.image_url = `/uploads/${profile.image_path}`;
                }
                const [education] = await db.execute('SELECT * FROM education WHERE profile_id = ?', [profile.id]);
                const [employment] = await db.execute('SELECT * FROM employment WHERE profile_id = ?', [profile.id]);
                profile.education = education;
                profile.employment = employment;
            } else {
                profile.education = [];
                profile.employment = [];
            }

            res.json(profile);
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch profile.' });
        }
    },

    /**
     * @swagger
     * /profiles/update:
     *   post:
     *     summary: Update profile (bio, LinkedIn, education, employment)
     *     description: Full profile update. Education and employment arrays are cleared and re-inserted (bulk replace). For granular edits use the individual PATCH/DELETE endpoints.
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               name: { type: string }
     *               bio: { type: string }
     *               linkedin_url: { type: string, format: uri }
     *               education:
     *                 type: array
     *                 items:
     *                   type: object
     *                   properties:
     *                     type: { type: string, enum: [degree, certification, licence, course] }
     *                     title: { type: string }
     *                     institution: { type: string }
     *                     url: { type: string }
     *                     completion_date: { type: string, format: date }
     *               employment:
     *                 type: array
     *                 items:
     *                   type: object
     *                   properties:
     *                     company: { type: string }
     *                     title: { type: string }
     *                     start_date: { type: string, format: date }
     *                     end_date: { type: string, format: date, nullable: true }
     *     responses:
     *       200:
     *         description: Profile updated successfully
     *       400:
     *         description: Validation errors
     */
    update: async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { name, bio, linkedin_url, education, employment } = req.body;
        const userId = req.user.id;
        const conn = await db.getConnection();

        try {
            await conn.beginTransaction();

            if (name) {
                await conn.execute('UPDATE users SET name = ? WHERE id = ?', [name, userId]);
            }

            let [profiles] = await conn.execute('SELECT id FROM profiles WHERE user_id = ?', [userId]);
            let profileId;

            if (profiles.length === 0) {
                const [result] = await conn.execute(
                    'INSERT INTO profiles (user_id, bio, linkedin_url) VALUES (?, ?, ?)',
                    [userId, bio || '', linkedin_url || '']
                );
                profileId = result.insertId;
            } else {
                profileId = profiles[0].id;
                await conn.execute(
                    'UPDATE profiles SET bio = ?, linkedin_url = ? WHERE id = ?',
                    [bio || '', linkedin_url || '', profileId]
                );
            }

            if (Array.isArray(education)) {
                await conn.execute('DELETE FROM education WHERE profile_id = ?', [profileId]);
                for (const edu of education) {
                    if (edu.type && edu.title) {
                        await conn.execute(
                            'INSERT INTO education (profile_id, type, title, url, institution, completion_date) VALUES (?, ?, ?, ?, ?, ?)',
                            [profileId, edu.type, edu.title, edu.url || '', edu.institution || '', edu.completion_date || null]
                        );
                    }
                }
            }

            if (Array.isArray(employment)) {
                await conn.execute('DELETE FROM employment WHERE profile_id = ?', [profileId]);
                for (const emp of employment) {
                    if (emp.company && emp.title) {
                        await conn.execute(
                            'INSERT INTO employment (profile_id, company, title, start_date, end_date) VALUES (?, ?, ?, ?, ?)',
                            [profileId, emp.company, emp.title, emp.start_date || null, emp.end_date || null]
                        );
                    }
                }
            }

            await conn.commit();
            res.json({ success: true, message: 'Profile updated successfully.', profile_id: profileId });
        } catch (err) {
            await conn.rollback();
            console.error('Profile update transaction error:', err);
            res.status(500).json({ success: false, error: 'Failed to update profile due to database error.' });
        } finally {
            conn.release();
        }
    },

    /**
     * @swagger
     * /profiles/upload:
     *   post:
     *     summary: Upload profile image
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         multipart/form-data:
     *           schema:
     *             type: object
     *             properties:
     *               image:
     *                 type: string
     *                 format: binary
     *                 description: JPG, PNG or WEBP (max 2MB)
     *     responses:
     *       200:
     *         description: Image uploaded successfully
     *       400:
     *         description: No image uploaded
     */
    uploadImage: async (req, res) => {
        if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });

        try {
            const fileName = req.file.filename;
            const userId = req.user.id;

            // Upsert logic: Check if profile exists, if not INSERT, otherwise UPDATE
            const [profiles] = await db.execute('SELECT id FROM profiles WHERE user_id = ?', [userId]);
            
            if (profiles.length === 0) {
                await db.execute(
                    'INSERT INTO profiles (user_id, image_path, bio, linkedin_url) VALUES (?, ?, ?, ?)',
                    [userId, fileName, '', '']
                );
            } else {
                await db.execute('UPDATE profiles SET image_path = ? WHERE user_id = ?', [fileName, userId]);
            }

            res.json({
                message: 'Image uploaded successfully.',
                image_url: `/uploads/${fileName}`,
                fileName: fileName
            });
        } catch (err) {
            console.error('Upload image error:', err);
            res.status(500).json({ error: 'Failed to upload image.' });
        }
    },

    /**
     * @swagger
     * /profiles/verify-event:
     *   post:
     *     summary: Verify event attendance to unlock bonus bidding slot
     *     description: Redeem a single-use attendance code to unlock a 4th monthly bidding slot (standard limit is 3).
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [code]
     *             properties:
     *               code: { type: string, example: 'ALUMNI2026-SPRING' }
     *     responses:
     *       200:
     *         description: Bonus slot unlocked
     *       400:
     *         description: Code already redeemed
     *       404:
     *         description: Invalid code
     */
    verifyEvent: async (req, res) => {
        const { code } = req.body;
        if (!code) return res.status(400).json({ error: 'Attendance code is required.' });

        try {
            const [codes] = await db.execute('SELECT * FROM event_codes WHERE code = ?', [code]);

            if (codes.length === 0) {
                return res.status(404).json({ error: 'This code is invalid. Please double check.' });
            }

            const codeEntry = codes[0];
            if (codeEntry.is_redeemed) {
                return res.status(400).json({ error: `This code was already redeemed by another user.` });
            }

            await db.execute(
                'UPDATE event_codes SET is_redeemed = 1, redeemed_by = ?, redeemed_at = NOW() WHERE id = ?',
                [req.user.id, codeEntry.id]
            );

            await db.execute(
                'UPDATE profiles SET has_event_bonus = 1 WHERE user_id = ?',
                [req.user.id]
            );

            res.json({ 
                message: `Success! You've unlocked your 4th bidding slot for this month.`,
                event: codeEntry.event_name
            });
        } catch (err) {
            console.error('VerifyEvent error:', err);
            res.status(500).json({ error: 'Verification system error. Please try again later.' });
        }
    },

    /**
     * @swagger
     * /profiles/completion:
     *   get:
     *     summary: Get profile completion status and percentage
     *     description: Returns a breakdown of which profile sections are complete and a weighted completion percentage.
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Profile completion data
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     *               properties:
     *                 completion_percentage: { type: integer, example: 72 }
     *                 completed_sections: { type: array, items: { type: string } }
     *                 missing_sections: { type: array, items: { type: string } }
     *                 is_complete: { type: boolean }
     */
    getCompletionStatus: async (req, res) => {
        try {
            const [profiles] = await db.execute('SELECT * FROM profiles WHERE user_id = ?', [req.user.id]);
            const profile = profiles[0] || null;

            const sections = [
                { key: 'biography',    label: 'Biography',             weight: 15, check: () => profile && profile.bio && profile.bio.trim().length > 0 },
                { key: 'linkedin',     label: 'LinkedIn URL',          weight: 10, check: () => profile && profile.linkedin_url && profile.linkedin_url.trim().length > 0 },
                { key: 'profile_image',label: 'Profile Image',         weight: 15, check: () => profile && profile.image_path },
                { key: 'degrees',      label: 'Degrees',               weight: 20, check: async () => { const [r] = await db.execute("SELECT id FROM education WHERE profile_id = ? AND type = 'degree'", [profile?.id]); return r.length > 0; } },
                { key: 'certifications',label: 'Certifications',       weight: 10, check: async () => { const [r] = await db.execute("SELECT id FROM education WHERE profile_id = ? AND type = 'certification'", [profile?.id]); return r.length > 0; } },
                { key: 'licences',     label: 'Professional Licences', weight: 10, check: async () => { const [r] = await db.execute("SELECT id FROM education WHERE profile_id = ? AND type = 'licence'", [profile?.id]); return r.length > 0; } },
                { key: 'courses',      label: 'Short Courses',         weight: 10, check: async () => { const [r] = await db.execute("SELECT id FROM education WHERE profile_id = ? AND type = 'course'", [profile?.id]); return r.length > 0; } },
                { key: 'employment',   label: 'Employment History',    weight: 10, check: async () => { const [r] = await db.execute('SELECT id FROM employment WHERE profile_id = ?', [profile?.id]); return r.length > 0; } },
            ];

            const completed = [];
            const missing = [];
            let score = 0;

            for (const section of sections) {
                if (!profile && ['degrees','certifications','licences','courses','employment'].includes(section.key)) {
                    missing.push(section.label);
                    continue;
                }
                const passed = await section.check();
                if (passed) {
                    completed.push(section.label);
                    score += section.weight;
                } else {
                    missing.push(section.label);
                }
            }

            res.json({
                completion_percentage: score,
                completed_sections: completed,
                missing_sections: missing,
                is_complete: score === 100,
            });
        } catch (err) {
            console.error('Completion status error:', err);
            res.status(500).json({ error: 'Failed to calculate profile completion.' });
        }
    },

    // - Per-Entry Education CRUD -

    /**
     * @swagger
     * /education/{id}:
     *   patch:
     *     summary: Update a single education entry
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *         description: Education entry ID
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               title: { type: string }
     *               institution: { type: string }
     *               url: { type: string }
     *               completion_date: { type: string, format: date }
     *     responses:
     *       200:
     *         description: Education entry updated
     *       403:
     *         description: Not the owner of this entry
     *       404:
     *         description: Entry not found
     */
    updateEducation: async (req, res) => {
        const entryId = req.params.id;
        const userId = req.user.id;

        try {
            // Verify ownership: education → profile → user
            const [rows] = await db.execute(
                `SELECT e.id FROM education e 
                 JOIN profiles p ON e.profile_id = p.id 
                 WHERE e.id = ? AND p.user_id = ?`,
                [entryId, userId]
            );
            if (rows.length === 0) {
                return res.status(404).json({ error: 'Education entry not found or does not belong to you.' });
            }

            const { title, institution, url, completion_date } = req.body;
            const updates = [];
            const values = [];

            if (title !== undefined)          { updates.push('title = ?');           values.push(title); }
            if (institution !== undefined)    { updates.push('institution = ?');     values.push(institution); }
            if (url !== undefined)            { updates.push('url = ?');             values.push(url); }
            if (completion_date !== undefined) { updates.push('completion_date = ?'); values.push(completion_date || null); }

            if (updates.length === 0) {
                return res.status(400).json({ error: 'No fields provided to update.' });
            }

            values.push(entryId);
            await db.execute(`UPDATE education SET ${updates.join(', ')} WHERE id = ?`, values);

            res.json({ message: 'Education entry updated successfully.' });
        } catch (err) {
            console.error('Update education error:', err);
            res.status(500).json({ error: 'Failed to update education entry.' });
        }
    },

    /**
     * @swagger
     * /education/{id}:
     *   delete:
     *     summary: Delete a single education entry
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *     responses:
     *       200:
     *         description: Education entry deleted
     *       404:
     *         description: Entry not found or not owned by user
     */
    deleteEducation: async (req, res) => {
        const entryId = req.params.id;
        const userId = req.user.id;

        try {
            const [rows] = await db.execute(
                `SELECT e.id FROM education e 
                 JOIN profiles p ON e.profile_id = p.id 
                 WHERE e.id = ? AND p.user_id = ?`,
                [entryId, userId]
            );
            if (rows.length === 0) {
                return res.status(404).json({ error: 'Education entry not found or does not belong to you.' });
            }

            await db.execute('DELETE FROM education WHERE id = ?', [entryId]);
            res.json({ message: 'Education entry deleted successfully.' });
        } catch (err) {
            console.error('Delete education error:', err);
            res.status(500).json({ error: 'Failed to delete education entry.' });
        }
    },

    /**
     * @swagger
     * /employment/{id}:
     *   patch:
     *     summary: Update a single employment entry
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               company: { type: string }
     *               title: { type: string }
     *               start_date: { type: string, format: date }
     *               end_date: { type: string, format: date, nullable: true }
     *     responses:
     *       200:
     *         description: Employment entry updated
     *       404:
     *         description: Entry not found or not owned by user
     */
    updateEmployment: async (req, res) => {
        const entryId = req.params.id;
        const userId = req.user.id;

        try {
            const [rows] = await db.execute(
                `SELECT e.id FROM employment e 
                 JOIN profiles p ON e.profile_id = p.id 
                 WHERE e.id = ? AND p.user_id = ?`,
                [entryId, userId]
            );
            if (rows.length === 0) {
                return res.status(404).json({ error: 'Employment entry not found or does not belong to you.' });
            }

            const { company, title, start_date, end_date } = req.body;
            const updates = [];
            const values = [];

            if (company !== undefined)    { updates.push('company = ?');    values.push(company); }
            if (title !== undefined)      { updates.push('title = ?');      values.push(title); }
            if (start_date !== undefined) { updates.push('start_date = ?'); values.push(start_date || null); }
            if (end_date !== undefined)   { updates.push('end_date = ?');   values.push(end_date || null); }

            if (updates.length === 0) {
                return res.status(400).json({ error: 'No fields provided to update.' });
            }

            values.push(entryId);
            await db.execute(`UPDATE employment SET ${updates.join(', ')} WHERE id = ?`, values);

            res.json({ message: 'Employment entry updated successfully.' });
        } catch (err) {
            console.error('Update employment error:', err);
            res.status(500).json({ error: 'Failed to update employment entry.' });
        }
    },

    /**
     * @swagger
     * /employment/{id}:
     *   delete:
     *     summary: Delete a single employment entry
     *     tags: [Profiles]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *     responses:
     *       200:
     *         description: Employment entry deleted
     *       404:
     *         description: Entry not found or not owned by user
     */
    deleteEmployment: async (req, res) => {
        const entryId = req.params.id;
        const userId = req.user.id;

        try {
            const [rows] = await db.execute(
                `SELECT e.id FROM employment e 
                 JOIN profiles p ON e.profile_id = p.id 
                 WHERE e.id = ? AND p.user_id = ?`,
                [entryId, userId]
            );
            if (rows.length === 0) {
                return res.status(404).json({ error: 'Employment entry not found or does not belong to you.' });
            }

            await db.execute('DELETE FROM employment WHERE id = ?', [entryId]);
            res.json({ message: 'Employment entry deleted successfully.' });
        } catch (err) {
            console.error('Delete employment error:', err);
            res.status(500).json({ error: 'Failed to delete employment entry.' });
        }
    }
};

module.exports = ProfileController;
