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
     *     summary: Place or update a blind bid for tomorrow's slot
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
     *               slot_date: { type: string, format: date }
     *               amount: { type: number }
     *     responses:
     *       200:
     *         description: Bid placed or updated
     */
    place: async (req, res) => {
        const { amount, slot_date } = req.body;
        const userId = req.user.id;

        if (!amount || !slot_date) {
            return res.status(400).json({ error: 'Amount and slot_date are required.' });
        }

        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

        if (slot_date !== tomorrowStr) {
            return res.status(400).json({ error: `Bidding is only allowed for tomorrow's slot (${tomorrowStr}).` });
        }

        try {
            const bidParts = slot_date.split('-');
            const bYear = parseInt(bidParts[0]);
            const bMonth = parseInt(bidParts[1]);
            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

            const [allBids] = await db.execute(
                'SELECT slot_date, status FROM bids WHERE user_id = ? AND MONTH(slot_date) = ? AND YEAR(slot_date) = ?',
                [req.user.id, bMonth, bYear]
            );

            const uniqueUsedDates = new Set();
            allBids.forEach(b => {
                const d = b.slot_date instanceof Date ? b.slot_date.toISOString().split('T')[0] : b.slot_date;
                if (b.status === 'won') uniqueUsedDates.add(d);
                else if (b.status === 'pending' && d >= todayStr) uniqueUsedDates.add(d);
            });

            const usedCount = uniqueUsedDates.size;

            const [profiles] = await db.execute('SELECT has_event_bonus FROM profiles WHERE user_id = ?', [req.user.id]);
            const limit = (profiles.length > 0 && profiles[0].has_event_bonus) ? 4 : 3;

            const isUpdatingThisDate = uniqueUsedDates.has(slot_date);

            if (!isUpdatingThisDate && usedCount >= limit) {
                return res.status(400).json({ error: `Monthly slot limit reached (${limit} days).` });
            }

            const [existing] = await db.execute('SELECT id, amount FROM bids WHERE user_id = ? AND slot_date = ?', [userId, slot_date]);
            
            if (existing.length > 0) {
                if (parseFloat(amount) <= parseFloat(existing[0].amount)) {
                    return res.status(400).json({ error: `Bid must be higher than £${parseFloat(existing[0].amount).toFixed(2)}.` });
                }
                await db.execute('UPDATE bids SET amount = ?, status = "pending", created_at = NOW() WHERE id = ?', [amount, existing[0].id]);
                return res.json({ message: `Bid updated. ${limit - usedCount} slots remaining.`, bid_id: existing[0].id });
            } else {
                const [result] = await db.execute(
                    'INSERT INTO bids (user_id, amount, slot_date, status) VALUES (?, ?, ?, "pending")',
                    [userId, amount, slot_date]
                );
                return res.json({ message: `Bid placed. ${limit - (usedCount + 1)} slots remaining.`, bid_id: result.insertId });
            }
        } catch (err) {
            res.status(500).json({ error: 'Failed to place bid.' });
        }
    },

    /**
     * @swagger
     * /bids/status:
     *   get:
     *     summary: Check your bid status for tomorrow
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Bid status
     */
    status: async (req, res) => {
        let { date } = req.query;
        if (!date) {
            const now = new Date();
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
        }

        try {
            const [myBids] = await db.execute('SELECT * FROM bids WHERE user_id = ? AND slot_date = ?', [req.user.id, date]);
            if (myBids.length === 0) return res.json({ status: 'No Bid', message: 'No bid for this date.' });

            const myBid = myBids[0];
            const [ahead] = await db.execute(
                'SELECT COUNT(*) as count FROM bids WHERE slot_date = ? AND (amount > ? OR (amount = ? AND created_at < ?))',
                [date, myBid.amount, myBid.amount, myBid.created_at]
            );

            const isTop = ahead[0].count === 0;
            res.json({ status: isTop ? 'Winning' : 'Losing', bid: myBid, position: ahead[0].count + 1 });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch status.' });
        }
    },

    /**
     * @swagger
     * /bids/mine:
     *   get:
     *     summary: View all your bids
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Bid history
     */
    mine: async (req, res) => {
        try {
            const [bids] = await db.execute('SELECT * FROM bids WHERE user_id = ? ORDER BY slot_date DESC', [req.user.id]);
            res.json({ bids });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch bids.' });
        }
    },

    /**
     * @swagger
     * /bids/{id}:
     *   delete:
     *     summary: Cancel a pending bid
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema: { type: integer }
     *     responses:
     *       200:
     *         description: Bid cancelled
     */
    cancel: async (req, res) => {
        const bidId = req.params.id;
        try {
            const [bids] = await db.execute('SELECT * FROM bids WHERE id = ?', [bidId]);
            if (bids.length === 0) return res.status(404).json({ error: 'Bid not found.' });
            if (bids[0].user_id !== req.user.id) return res.status(403).json({ error: 'Not your bid.' });
            if (bids[0].status !== 'pending') return res.status(400).json({ error: 'Only pending bids can be cancelled.' });

            await db.execute('DELETE FROM bids WHERE id = ?', [bidId]);
            res.json({ message: 'Bid cancelled.' });
        } catch (err) {
            res.status(500).json({ error: 'Failed to cancel bid.' });
        }
    },

    /**
     * @swagger
     * /bids/tomorrow:
     *   get:
     *     summary: View tomorrow's slot overview
     *     tags: [Bidding]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Tomorrow's slot data
     */
    tomorrow: async (req, res) => {
        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

        try {
            const [countResult] = await db.execute('SELECT COUNT(*) as total FROM bids WHERE slot_date = ?', [tomorrowStr]);
            const [myBid] = await db.execute('SELECT id, amount, status FROM bids WHERE user_id = ? AND slot_date = ?', [req.user.id, tomorrowStr]);
            const [winner] = await db.execute('SELECT id FROM bids WHERE slot_date = ? AND status = "won"', [tomorrowStr]);

            res.json({ date: tomorrowStr, total_bids: countResult[0].total, your_bid: myBid[0] || null, winner_selected: winner.length > 0 });
        } catch (err) {
            res.status(500).json({ error: 'Failed to fetch tomorrow\'s data.' });
        }
    }
};

module.exports = BidController;
