/**
 * Seed Script — Generates 50+ realistic alumni with education, employment, and donations.
 * Run: node seed_data.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const programmes = ['Computer Science', 'Software Engineering', 'Business Management', 'Data Science', 'Cyber Security', 'Information Systems', 'Electrical Engineering', 'Mechanical Engineering'];
const industries = ['FinTech', 'HealthTech', 'EdTech', 'E-Commerce', 'Consulting', 'Banking', 'Cloud Computing', 'Cyber Security', 'AI & Machine Learning', 'GameDev', 'Government', 'Telecom'];

const certifications = [
    'AWS Solutions Architect', 'AWS Cloud Practitioner', 'Docker Certified Associate',
    'Kubernetes Administrator (CKA)', 'Google Cloud Professional', 'Microsoft Azure Fundamentals',
    'CompTIA Security+', 'Certified Ethical Hacker (CEH)', 'CISSP', 'PMP',
    'Scrum Master (CSM)', 'ITIL 4 Foundation', 'Terraform Associate',
    'MongoDB Developer', 'Oracle Java SE Developer', 'Cisco CCNA'
];

const courses = [
    'Machine Learning Specialization', 'Data Analytics with Python', 'Full-Stack Web Development',
    'DevOps Engineering', 'Blockchain Fundamentals', 'UX/UI Design', 'Agile Project Management',
    'Business Intelligence', 'Deep Learning with TensorFlow', 'Cloud Architecture Patterns'
];

const companies = [
    'Google', 'Microsoft', 'Amazon', 'Meta', 'Apple', 'IBM', 'Deloitte', 'PwC',
    'JP Morgan', 'Goldman Sachs', 'Barclays', 'HSBC', 'Accenture', 'Capgemini',
    'Revolut', 'Stripe', 'Shopify', 'Spotify', 'Tesla', 'Netflix', 'Infosys',
    'TCS', 'Wipro', 'BT Group', 'Sky', 'BBC Digital', 'NHS Digital', 'GovTech'
];

const jobTitles = [
    'Software Engineer', 'Senior Developer', 'Data Analyst', 'Cloud Engineer',
    'DevOps Engineer', 'Product Manager', 'Security Analyst', 'Full-Stack Developer',
    'Machine Learning Engineer', 'Solutions Architect', 'Technical Lead', 'QA Engineer',
    'Systems Administrator', 'Business Analyst', 'Frontend Developer', 'Backend Developer',
    'Site Reliability Engineer', 'Database Administrator'
];

const firstNames = ['James', 'Emma', 'Oliver', 'Sophie', 'William', 'Amelia', 'Harry', 'Isla', 'Jack', 'Mia', 'George', 'Charlotte', 'Thomas', 'Emily', 'Charlie', 'Ava', 'Oscar', 'Ella', 'Leo', 'Grace', 'Archie', 'Lily', 'Jacob', 'Ruby', 'Arthur', 'Freya', 'Noah', 'Poppy', 'Ethan', 'Chloe', 'Ravi', 'Priya', 'Arjun', 'Fatima', 'Mohamed', 'Aisha', 'Chen', 'Li', 'Yuki', 'Sakura', 'Carlos', 'Maria', 'Ahmed', 'Zara', 'Kwame', 'Amara', 'Ivan', 'Olga', 'Sergei', 'Natasha'];

const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perera', 'Fernando', 'Silva', 'Wickramasinghe', 'Jayasuriya', 'Patel', 'Shah', 'Kumar', 'Singh', 'Nakamura', 'Tanaka', 'Kim', 'Park', 'Chen', 'Wang', 'Liu', 'Zhang', 'Ali', 'Khan', 'Hassan', 'Ibrahim', 'Okafor', 'Mensah', 'Ivanov', 'Petrov'];

const campaigns = ['Annual Fund 2024', 'Tech Lab Upgrade', 'Scholarship Fund', 'Library Expansion', 'Research Grant', 'Sports Facility', 'Innovation Hub'];

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randDate = (yearFrom, yearTo) => {
    const y = randInt(yearFrom, yearTo);
    const m = String(randInt(1, 12)).padStart(2, '0');
    const d = String(randInt(1, 28)).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

async function seed() {
    const pool = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASS || '',
        database: process.env.DB_NAME || 'alumni_db_cw2',
        waitForConnections: true,
        connectionLimit: 5,
    });

    console.log('🌱 Seeding database...\n');

    const defaultPassword = await bcrypt.hash('Test@1234', 12);
    const NUM_ALUMNI = 55;

    for (let i = 1; i <= NUM_ALUMNI; i++) {
        const firstName = rand(firstNames);
        const lastName = rand(lastNames);
        const name = `${firstName} ${lastName}`;
        const programme = rand(programmes);
        const gradYear = randInt(2018, 2025);
        const industry = rand(industries);
        const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@uow.ac.uk`;

        try {
            // Insert user
            const [userResult] = await pool.execute(
                'INSERT INTO users (name, email, password, role, programme, graduation_year, industry_sector, is_verified) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
                [name, email, defaultPassword, 'alumni', programme, gradYear, industry]
            );
            const userId = userResult.insertId;

            // Insert profile
            const [profileResult] = await pool.execute(
                'INSERT INTO profiles (user_id, bio, linkedin_url) VALUES (?, ?, ?)',
                [userId, `${programme} graduate from the class of ${gradYear}. Currently working in ${industry}.`, `https://linkedin.com/in/${firstName.toLowerCase()}-${lastName.toLowerCase()}-${i}`]
            );
            const profileId = profileResult.insertId;

            // Insert degree
            await pool.execute(
                'INSERT INTO education (profile_id, type, title, institution, completion_date) VALUES (?, ?, ?, ?, ?)',
                [profileId, 'degree', `BSc (Hons) ${programme}`, 'University of Westminster', `${gradYear}-07-15`]
            );

            // Random certifications (1-3)
            const numCerts = randInt(1, 3);
            const usedCerts = new Set();
            for (let c = 0; c < numCerts; c++) {
                let cert = rand(certifications);
                while (usedCerts.has(cert)) cert = rand(certifications);
                usedCerts.add(cert);
                await pool.execute(
                    'INSERT INTO education (profile_id, type, title, institution, completion_date) VALUES (?, ?, ?, ?, ?)',
                    [profileId, 'certification', cert, rand(['Coursera', 'Udemy', 'AWS Training', 'Google Cloud', 'Microsoft Learn', 'Linux Foundation']), randDate(gradYear, 2025)]
                );
            }

            // Random courses (0-2)
            const numCourses = randInt(0, 2);
            for (let c = 0; c < numCourses; c++) {
                await pool.execute(
                    'INSERT INTO education (profile_id, type, title, institution, completion_date) VALUES (?, ?, ?, ?, ?)',
                    [profileId, 'course', rand(courses), rand(['Coursera', 'edX', 'Pluralsight', 'LinkedIn Learning']), randDate(gradYear, 2025)]
                );
            }

            // Employment (1-3 entries)
            const numJobs = randInt(1, 3);
            let lastEnd = `${gradYear}-09-01`;
            for (let j = 0; j < numJobs; j++) {
                const startYear = parseInt(lastEnd.split('-')[0]) + (j === 0 ? 0 : 1);
                const endYear = startYear + randInt(1, 3);
                const start = `${startYear}-${String(randInt(1, 12)).padStart(2, '0')}-01`;
                const end = j < numJobs - 1 ? `${endYear}-${String(randInt(1, 12)).padStart(2, '0')}-28` : null;
                
                await pool.execute(
                    'INSERT INTO employment (profile_id, company, title, start_date, end_date) VALUES (?, ?, ?, ?, ?)',
                    [profileId, rand(companies), rand(jobTitles), start, end]
                );
                lastEnd = end || start;
            }

            // Random donations (0-2)
            const numDonations = randInt(0, 2);
            for (let d = 0; d < numDonations; d++) {
                await pool.execute(
                    'INSERT INTO donations (user_id, amount, campaign, donated_at) VALUES (?, ?, ?, ?)',
                    [userId, (randInt(10, 500) + Math.random()).toFixed(2), rand(campaigns), randDate(2023, 2025) + ' 12:00:00']
                );
            }

            console.log(`  ✓ ${i}/${NUM_ALUMNI} — ${name} (${programme}, ${gradYear}, ${industry})`);
        } catch (err) {
            console.error(`  ✗ ${i}/${NUM_ALUMNI} — Error:`, err.message);
        }
    }

    // Create a developer account for API key testing
    try {
        await pool.execute(
            'INSERT INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, 1)',
            ['Dev Admin', 'dev@uow.ac.uk', defaultPassword, 'developer']
        );
        console.log('\n  ✓ Developer account created: dev@uow.ac.uk / Test@1234');
    } catch (err) {
        console.log('\n  ℹ Developer account may already exist.');
    }

    // Seed event codes
    const eventCodes = ['ALUMNI2026-SPRING', 'TECHFEST-2026', 'CAREER-DAY-2026', 'HACKATHON-Q2', 'GRADUATION-2026'];
    for (const code of eventCodes) {
        try {
            await pool.execute(
                'INSERT INTO event_codes (code, event_name) VALUES (?, ?)',
                [code, code.replace(/-/g, ' ')]
            );
        } catch (err) { /* ignore duplicates */ }
    }
    console.log('  ✓ Event codes seeded.\n');

    console.log('🎉 Seeding complete!\n');
    console.log('Login credentials:');
    console.log('  Alumni:    <firstname>.<lastname><n>@uow.ac.uk / Test@1234');
    console.log('  Developer: dev@uow.ac.uk / Test@1234\n');

    await pool.end();
    process.exit(0);
}

seed().catch(err => {
    console.error('Seed failed:', err);
    process.exit(1);
});
