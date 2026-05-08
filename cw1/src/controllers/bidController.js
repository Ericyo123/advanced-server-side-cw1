const db = require('../config/db');

/**
 * @swagger
 * tags:
 *   name: Bidding
 *   description: Blind bidding engine and slot management
 */

const BidController = {
    /**
     * @swagger
     * /bids/place:
     *   post:
     *     summary: Place or update a blind bid for Tomorrow's slot
     *     description: |
     *       Allows alumni to bid for the single exclusive slot available for the next day.
     *       The slot_date MUST be exactly tomorrow's date (YYYY-MM-DD).
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [slot_date, amount]
     *             properties:
     *               slot_date: { type: string, format: date, example: '2026-04-11' }
     *               amount: { type: number, example: 25.50 }
     *     responses:
     *       200:
     *         description: Bid placed or updated successfully for tomorrow
     *       400:
     *         description: Validation error (e.g. date is not tomorrow) or monthly limit reached
     */
    place: async (req, res) => {
        const { amount, slot_date } = req.body;
        const userId = req.user.id;

        if (!amount || !slot_date) {
            return res.status(400).json({ error: 'Amount and slot_date are required.' });
        }

        // --- SPEC ENFORCEMENT: ONLY TOMORROW'S SLOT ---
        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        
        // Robust local YYYY-MM-DD formatting
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        const tomorrowStr = `${yyyy}-${mm}-${dd}`;

        if (slot_date !== tomorrowStr) {
            return res.status(400).json({ 
                error: `Bidding is only allowed for tomorrow's slot (${tomorrowStr}).`,
                expected: tomorrowStr,
                provided: slot_date
            });
        }

        try {
            // Parse targeted date components
            const bidParts = slot_date.split('-');
            const bYear = parseInt(bidParts[0]);
            const bMonth = parseInt(bidParts[1]);

            // Robust local date formatting for Today
            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

            // Fetch ALL bids for this user in the target month and count them in JS for reliability
            const [allBids] = await db.execute(
                'SELECT slot_date, status FROM bids WHERE user_id = ? AND MONTH(slot_date) = ? AND YEAR(slot_date) = ?',
                [req.user.id, bMonth, bYear]
            );

            // Group by date to count unique days used/committed
            const uniqueUsedDates = new Set();
            allBids.forEach(b => {
                // Formatting back to string just in case DB returns Date objects
                const d = b.slot_date instanceof Date ? b.slot_date.toISOString().split('T')[0] : b.slot_date;
                
                if (b.status === 'won') {
                    uniqueUsedDates.add(d);
                } else if (b.status === 'pending' && d >= todayStr) {
                    uniqueUsedDates.add(d);
                }
            });

            const usedCount = uniqueUsedDates.size;

            const [profiles] = await db.execute('SELECT has_event_bonus FROM profiles WHERE user_id = ?', [req.user.id]);
            const limit = (profiles.length > 0 && profiles[0].has_event_bonus) ? 4 : 3;

            // Check if this specific target date is already in our 'used' set
            const isUpdatingThisDate = uniqueUsedDates.has(slot_date);

            // If it's a NEW date and we're at limit, block it
            if (!isUpdatingThisDate && usedCount >= limit) {
                return res.status(400).json({ error: `Monthly slot limit reached (${limit} days per month). You have already used or bid for ${usedCount} days in ${bMonth}/${bYear}.` });
            }

            // Perform DB action
            const [existing] = await db.execute('SELECT id, amount FROM bids WHERE user_id = ? AND slot_date = ?', [userId, slot_date]);
            
            if (existing.length > 0) {
                if (parseFloat(amount) <= parseFloat(existing[0].amount)) {
                    return res.status(400).json({ error: `Bid must be higher than your previous bid of £${parseFloat(existing[0].amount).toFixed(2)}.` });
                }

                // FIX: Actually update the database!
                await db.execute(
                    'UPDATE bids SET amount = ?, status = "pending", created_at = NOW() WHERE id = ?',
                    [amount, existing[0].id]
                );

                return res.json({ 
                    message: `Bid updated. ${limit - usedCount} slots remaining this month.`, 
                    bid_id: existing[0].id,
                    remaining_wins: limit - usedCount 
                });
            } else {
                const [result] = await db.execute(
                    'INSERT INTO bids (user_id, amount, slot_date, status) VALUES (?, ?, ?, "pending")',
                    [userId, amount, slot_date]
                );
                
                return res.json({ 
                    message: `Bid placed. ${limit - (usedCount + 1)} slots remaining this month.`, 
                    bid_id: result.insertId,
                    remaining_wins: limit - (usedCount + 1)
                });
            }
        } catch (err) {
            res.status(500).json({ error: 'Failed to place bid.' });
        }
    },

    /**
     * @swagger
     * /bids/status:
     *   get:
     *     summary: Check your current bid status for tomorrow's slot
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: query
     *         name: date
     *         schema:
     *           type: string
     *           format: date
     *         description: Optional slot date. Defaults to tomorrow if omitted.
     *     responses:
     *       200:
     *         description: Current bid position and status for the requested slot
     */
    status: async (req, res) => {
        let { date } = req.query;
        if (!date) {
            const now = new Date();
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            const yyyy = tomorrow.getFullYear();
            const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
            const dd = String(tomorrow.getDate()).padStart(2, '0');
            date = `${yyyy}-${mm}-${dd}`;
        }

        try {
            const [myBids] = await db.execute('SELECT * FROM bids WHERE user_id = ? AND slot_date = ?', [req.user.id, date]);
            
            if (myBids.length === 0) {
                return res.json({ status: 'No Bid', message: 'You have not placed a bid for this date.' });
            }

            const myBid = myBids[0];

            // 1. Get count of people who are "ahead" of this user
            // Someone is ahead if:
            //   - They have a higher bid amount
            //   - They have the same amount but their bid was created EARLIER (tie-break rule)
            const [ahead] = await db.execute(
                'SELECT COUNT(*) as count FROM bids WHERE slot_date = ? AND (amount > ? OR (amount = ? AND created_at < ?))',
                [date, myBid.amount, myBid.amount, myBid.created_at]
            );

            const isCurrentlyTop = ahead[0].count === 0;

            res.json({
                status: isCurrentlyTop ? 'Winning' : 'Losing',
                bid: myBid,
                position: ahead[0].count + 1,
                message: isCurrentlyTop ? 'You are currently the top eligible bidder.' : 'Another bidder is currently ahead of you.'
            });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch status.' });
        }
    },

    /**
     * @swagger
     * /bids/mine:
     *   get:
     *     summary: View all of your bids (history)
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Array of all bids placed by the authenticated user
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     *               properties:
     *                 bids:
     *                   type: array
     *                   items:
     *                     type: object
     *                     properties:
     *                       id: { type: integer }
     *                       amount: { type: number }
     *                       slot_date: { type: string, format: date }
     *                       status: { type: string, enum: [pending, won, lost] }
     *                       created_at: { type: string, format: date-time }
     */
    mine: async (req, res) => {
        try {
            const [bids] = await db.execute(
                'SELECT * FROM bids WHERE user_id = ? ORDER BY slot_date DESC',
                [req.user.id]
            );
            res.json({ bids });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch your bids.' });
        }
    },

    /**
     * @swagger
     * /bids/{id}:
     *   delete:
     *     summary: Cancel a pending bid
     *     description: Allows an alumni to cancel one of their own bids. Only bids with status "pending" can be cancelled.
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: integer
     *         description: The bid ID to cancel
     *     responses:
     *       200:
     *         description: Bid cancelled successfully
     *       400:
     *         description: Bid is not in pending status
     *       403:
     *         description: Bid does not belong to the authenticated user
     *       404:
     *         description: Bid not found
     */
    cancel: async (req, res) => {
        const bidId = req.params.id;
        const userId = req.user.id;

        try {
            const [bids] = await db.execute('SELECT * FROM bids WHERE id = ?', [bidId]);

            if (bids.length === 0) {
                return res.status(404).json({ error: 'Bid not found.' });
            }

            const bid = bids[0];

            if (bid.user_id !== userId) {
                return res.status(403).json({ error: 'You can only cancel your own bids.' });
            }

            if (bid.status !== 'pending') {
                return res.status(400).json({ error: `Cannot cancel a bid with status "${bid.status}". Only pending bids can be cancelled.` });
            }

            await db.execute('DELETE FROM bids WHERE id = ?', [bidId]);

            res.json({ message: 'Bid cancelled successfully.', cancelled_bid_id: parseInt(bidId) });
        } catch (err) {
            console.error('Cancel bid error:', err);
            res.status(500).json({ error: 'Failed to cancel bid.' });
        }
    },

    /**
     * @swagger
     * /bids/tomorrow:
     *   get:
     *     summary: View tomorrow's slot overview (The official "View Tomorrow's Slot" requirement)
     *     description: Returns a summary of bidding activity for tomorrow's date.
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Tomorrow's slot overview
     */
    tomorrow: async (req, res) => {
        const userId = req.user.id;
        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        const tomorrowStr = `${yyyy}-${mm}-${dd}`;

        try {
            // Total bid count for tomorrow
            const [countResult] = await db.execute(
                'SELECT COUNT(*) as total FROM bids WHERE slot_date = ?',
                [tomorrowStr]
            );

            // Check if this user already has a bid for tomorrow
            const [myBid] = await db.execute(
                'SELECT id, amount, status, created_at FROM bids WHERE user_id = ? AND slot_date = ?',
                [userId, tomorrowStr]
            );

            // Check if a winner was already selected
            const [winner] = await db.execute(
                'SELECT id FROM bids WHERE slot_date = ? AND status = "won"',
                [tomorrowStr]
            );

            res.json({
                date: tomorrowStr,
                total_bids: countResult[0].total,
                your_bid: myBid.length > 0 ? myBid[0] : null,
                winner_selected: winner.length > 0
            });
        } catch (err) {
            console.error('Tomorrow slot error:', err);
            res.status(500).json({ error: 'Failed to fetch tomorrow\'s slot data.' });
        }
    }
};

module.exports = BidController;
