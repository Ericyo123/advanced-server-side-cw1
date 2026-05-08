const db = require('./src/config/db');

async function seed() {
    try {
        console.log('--- Database Seeding: Event Codes ---');
        
        // 1. Ensure table exists
        await db.execute(`
            CREATE TABLE IF NOT EXISTS event_codes (
                id INT AUTO_INCREMENT PRIMARY KEY,
                code VARCHAR(50) NOT NULL UNIQUE,
                event_name VARCHAR(100) NOT NULL,
                is_redeemed BOOLEAN DEFAULT FALSE,
                redeemed_by INT DEFAULT NULL,
                redeemed_at TIMESTAMP NULL,
                FOREIGN KEY (redeemed_by) REFERENCES users(id) ON DELETE SET NULL,
                INDEX (code)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // 2. Data to insert
        const codes = [
            ['GALA-2026-XJ9-99', 'Annual Alumni Gala 2026'],
            ['TECH-SUMMIT-2026-B2', 'Global Tech Summit'],
            ['MBA-BRUNCH-K8-23', 'MBA Networking Brunch'],
            ['EXPO-STARTUP-H7-11', 'Innovation & Startup Expo'],
            ['LEAD-2026-V5-44', 'Leadership Excellence Seminar'],
            ['SUSTAIN-FIN-Q1-90', 'Sustainability Finance Workshop'],
            ['MENTOR-KICK-D4-02', 'Alumni Mentorship Kickoff'],
            ['WIT-2026-L9-77', 'Women in Tech Evening'],
            ['HEALTH-SYM-C3-55', 'Global Health Symposium'],
            ['AI-FORUM-2026-N1', 'AI & Future of Work Forum'],
            ['ENTRE-MASTER-P6-12', 'Entrepreneurship Masterclass'],
            ['CAREER-FAIR-M8-33', 'Alumni Career Fair 2026'],
            ['CYBER-CONF-S2-88', 'Cybersecurity Leaders Meetup'],
            ['ARTS-2026-G5-22', 'Creative Arts Showcase'],
            ['FOUNDERS-DAY-26-Z0', 'University Founders Day']
        ];

        // 3. Insert each code (ignore duplicates)
        for (const [code, name] of codes) {
            try {
                await db.execute(
                    'INSERT IGNORE INTO event_codes (code, event_name) VALUES (?, ?)',
                    [code, name]
                );
                console.log(`- Seeded: ${code}`);
            } catch (err) {
                console.error(`- FAILED ${code}: ${err.message}`);
            }
        }

        console.log('--- Seeding Completed ---');
        process.exit(0);
    } catch (err) {
        console.error('Migration Fatal Error:', err);
        process.exit(1);
    }
}

seed();
