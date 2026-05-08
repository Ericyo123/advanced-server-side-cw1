-- ============================================================
-- Alumni Analytics & Intelligence Dashboard — CW2
-- Extended Database Schema (3NF Normalized)
-- ============================================================

CREATE DATABASE IF NOT EXISTS alumni_db_cw2;
USE alumni_db_cw2;

-- 1. Users table (extended with programme, graduation, industry)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('alumni', 'developer') DEFAULT 'alumni',
    programme VARCHAR(100) DEFAULT NULL,
    graduation_year INT DEFAULT NULL,
    industry_sector VARCHAR(100) DEFAULT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    verification_token VARCHAR(255),
    verification_expiry DATETIME,
    reset_token VARCHAR(255),
    reset_expiry DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (email),
    INDEX (programme),
    INDEX (graduation_year),
    INDEX (industry_sector)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Password history (prevent reuse — security marks)
CREATE TABLE IF NOT EXISTS password_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Profiles table
CREATE TABLE IF NOT EXISTS profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    bio TEXT,
    linkedin_url VARCHAR(255),
    image_path VARCHAR(255),
    appearances_this_month INT DEFAULT 0,
    has_event_bonus BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Education table (Degrees, Certs, Licences, Courses)
CREATE TABLE IF NOT EXISTS education (
    id INT AUTO_INCREMENT PRIMARY KEY,
    profile_id INT NOT NULL,
    type ENUM('degree', 'certification', 'licence', 'course') NOT NULL,
    title VARCHAR(255) NOT NULL,
    url VARCHAR(255),
    institution VARCHAR(255),
    completion_date DATE,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
    INDEX (type),
    INDEX (completion_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Employment table
CREATE TABLE IF NOT EXISTS employment (
    id INT AUTO_INCREMENT PRIMARY KEY,
    profile_id INT NOT NULL,
    company VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,
    start_date DATE,
    end_date DATE,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
    INDEX (start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Bids table
CREATE TABLE IF NOT EXISTS bids (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    slot_date DATE NOT NULL,
    status ENUM('pending', 'won', 'lost') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. API Keys (enhanced with granular scopes)
CREATE TABLE IF NOT EXISTS api_keys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(50) DEFAULT 'default',
    scope VARCHAR(255) DEFAULT 'full',
    token_prefix VARCHAR(10),
    expires_at DATETIME,
    last_used_at TIMESTAMP NULL,
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX (token_prefix, revoked)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. Usage Logs (audit trail)
CREATE TABLE IF NOT EXISTS usage_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    key_id INT DEFAULT NULL,
    endpoint VARCHAR(255) NOT NULL,
    method VARCHAR(10) NOT NULL,
    ip_address VARCHAR(45),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. Event Codes (Bonus Slots)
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

-- 10. Donations table (analytics + scoping demo)
CREATE TABLE IF NOT EXISTS donations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    campaign VARCHAR(100),
    donated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX (campaign),
    INDEX (donated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. Filter Presets (saved analytics filters)
CREATE TABLE IF NOT EXISTS filter_presets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    filters JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- - Performance Indexes -
CREATE INDEX IF NOT EXISTS idx_bids_slot_status ON bids (slot_date, status);
CREATE INDEX IF NOT EXISTS idx_bids_user_slot ON bids (user_id, slot_date);
CREATE INDEX IF NOT EXISTS idx_education_profile_type ON education (profile_id, type);
CREATE INDEX IF NOT EXISTS idx_profiles_user ON profiles (user_id);
