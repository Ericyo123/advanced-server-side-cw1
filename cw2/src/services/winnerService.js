const db = require('../config/db');

/**
 * Winner Selection Service
 * Runs daily at midnight via cron to select the highest bidder for "Alumni of the Day".
 */
const WinnerService = {
    processWinners: async () => {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;

        try {
            // Check if a winner already exists for today
            const [existing] = await db.execute(
                'SELECT id FROM bids WHERE slot_date = ? AND status = "won"',
                [todayStr]
            );

            if (existing.length > 0) {
                return { message: 'Winner already selected for today.' };
            }

            // Select highest bidder (tie-break: earliest bid)
            const [topBid] = await db.execute(
                `SELECT b.*, u.name, u.email 
                 FROM bids b 
                 JOIN users u ON b.user_id = u.id 
                 WHERE b.slot_date = ? AND b.status = 'pending'
                 ORDER BY b.amount DESC, b.created_at ASC 
                 LIMIT 1`,
                [todayStr]
            );

            if (topBid.length === 0) {
                return { message: 'No bids for today.' };
            }

            const winner = topBid[0];

            // Mark winner
            await db.execute('UPDATE bids SET status = "won" WHERE id = ?', [winner.id]);

            // Mark all other bids for today as lost
            await db.execute(
                'UPDATE bids SET status = "lost" WHERE slot_date = ? AND id != ?',
                [todayStr, winner.id]
            );

            // Increment appearance count
            await db.execute(
                'UPDATE profiles SET appearances_this_month = appearances_this_month + 1 WHERE user_id = ?',
                [winner.user_id]
            );

            return {
                message: 'Winner selected.',
                winner: { id: winner.user_id, name: winner.name, email: winner.email, amount: winner.amount }
            };
        } catch (err) {
            console.error('[WinnerService] Error:', err);
            throw err;
        }
    }
};

module.exports = WinnerService;
