const db = require('../config/db');
const { sendWinnerNotification, sendLoserNotification } = require('./mailService');

/**
 * WinnerService — Automated Daily Winner Selection Engine
 *
 * This service implements the core business logic for selecting the
 * "Alumni of the Day". It is invoked by the midnight cron job in server.js.
 *
 * Algorithm:
 *   1. Guard against double-processing (idempotent operation).
 *   2. Fetch all bids for the target date, sorted highest-first.
 *   3. Respect the monthly win limit (3 standard, 4 with event bonus):
 *      Walk down the sorted list and skip anyone who has hit their cap.
 *      The first eligible bidder becomes the winner.
 *   4. Mark all losing bids as 'lost', then mark the winner as 'won'.
 *   5. Increment the winner's appearance counter.
 *   6. Dispatch winner/loser email notifications via mailService.
 *
 * Tie-breaking: If two alumni bid the exact same amount, the one who
 * placed their bid EARLIEST (created_at ASC) wins — first-come wins ties.
 */
const WinnerService = {
    /**
     * Process winners for a given date.
     * @param {string} [date] - ISO date string (YYYY-MM-DD). Defaults to today.
     * @returns {Promise<object>} Result object describing the outcome.
     */
    processWinners: async (date) => {
        // Default to today's date if not explicitly provided (e.g. by cron)
        let targetDate = date;
        if (!targetDate) {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            targetDate = `${yyyy}-${mm}-${dd}`;
        }
        
        try {
            // - GUARD: Prevent running twice for the same date (idempotency) -
            // If a winner was already selected today, skip to avoid double-crediting.
            const [existing] = await db.execute(
                'SELECT id FROM bids WHERE slot_date = ? AND status = "won"',
                [targetDate]
            );
            if (existing.length > 0) return { message: 'Winner already selected for this date.' };

            // - STEP 1: Fetch all bids sorted by amount DESC, then time ASC (tie-break) -
            const [bids] = await db.execute(
                'SELECT * FROM bids WHERE slot_date = ? ORDER BY amount DESC, created_at ASC',
                [targetDate]
            );
            if (bids.length === 0) return { message: 'No bids for this date.' };

            const month = new Date(targetDate).getMonth() + 1;
            const year = new Date(targetDate).getFullYear();
            let winner = null;

            // - STEP 2: Walk sorted bids and find the first eligible winner -
            // An alumni is ineligible if they have already won the monthly maximum.
            // Standard limit: 3. Event bonus limit: 4.
            for (const bid of bids) {
                // Count how many times this user has won this month
                const [wins] = await db.execute(
                    'SELECT COUNT(*) as count FROM bids WHERE user_id = ? AND status = "won" AND MONTH(slot_date) = ? AND YEAR(slot_date) = ?',
                    [bid.user_id, month, year]
                );
                
                // Check if this user holds an event attendance bonus (unlocks 4th win)
                const [profiles] = await db.execute('SELECT has_event_bonus FROM profiles WHERE user_id = ?', [bid.user_id]);
                const limit = (profiles.length > 0 && profiles[0].has_event_bonus) ? 4 : 3;

                if (wins[0].count < limit) {
                    winner = bid; // First eligible high bidder is our winner
                    break;
                }
            }

            // - STEP 3: Mark all bids as 'lost', then override the winner -
            // This two-step approach ensures no bid is accidentally left in 'pending'.
            await db.execute('UPDATE bids SET status = "lost" WHERE slot_date = ?', [targetDate]);

            // - STEP 4: Send notifications to losing bidders -
            for (const bid of bids) {
                if (winner && bid.id === winner.id) continue; // skip the winner
                const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [bid.user_id]);
                if (users.length > 0) {
                    await sendLoserNotification(users[0].email, users[0].name.split(' ')[0]);
                }
            }

            if (winner) {
                // - STEP 5: Crown the winner and record their appearance -
                await db.execute('UPDATE bids SET status = "won" WHERE id = ?', [winner.id]);
                // Increment monthly appearance count (used to surface profile in featured section)
                await db.execute('UPDATE profiles SET appearances_this_month = appearances_this_month + 1 WHERE user_id = ?', [winner.user_id]);
                
                // - STEP 6: Notify the winner by email -
                const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [winner.user_id]);
                if (users.length > 0) {
                    await sendWinnerNotification(users[0].email, users[0].name.split(' ')[0], winner.amount);
                }

                return { status: 'success', winner_id: winner.user_id, amount: winner.amount };
            }

            return { message: 'No eligible winners (all hit monthly limit).' };
        } catch (err) {
            console.error('[WinnerService] Error:', err);
            throw err;
        }
    }
};

module.exports = WinnerService;
