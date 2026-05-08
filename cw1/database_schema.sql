CREATE DATABASE IF NOT EXISTS alumni_db;
USE alumni_db;

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('alumni', 'developer') DEFAULT 'alumni',
    is_verified BOOLEAN DEFAULT FALSE,
    verification_token VARCHAR(255),
    verification_expiry DATETIME,
    reset_token VARCHAR(255),
    reset_expiry DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Profiles table
CREATE TABLE IF NOT EXISTS profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    bio TEXT,
    linkedin_url VARCHAR(255),
    image_path VARCHAR(255),
    appearances_this_month INT DEFAULT 0,
    has_event_bonus BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Education table (Degrees, Certs, Licences, Courses)
CREATE TABLE IF NOT EXISTS education (
    id INT AUTO_INCREMENT PRIMARY KEY,
    profile_id INT NOT NULL,
    type ENUM('degree', 'certification', 'licence', 'course') NOT NULL,
    title VARCHAR(255) NOT NULL,
    url VARCHAR(255),
    institution VARCHAR(255),
    completion_date DATE,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Employment table
CREATE TABLE IF NOT EXISTS employment (
    id INT AUTO_INCREMENT PRIMARY KEY,
    profile_id INT NOT NULL,
    company VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,
    start_date DATE,
    end_date DATE,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Bids table
CREATE TABLE IF NOT EXISTS bids (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    slot_date DATE NOT NULL,
    status ENUM('pending', 'won', 'lost') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. API Keys (Bearer Tokens)
CREATE TABLE IF NOT EXISTS api_keys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(50) DEFAULT 'default',
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Usage Logs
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

-- (Rate limiting handled in-memory by express-rate-limit middleware — no DB table needed)


-- ============================================================
-- Schema Alterations (run after initial table creation)
-- ============================================================

-- Users: add name and verification token expiry (kept for back-compat if needed)
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(100) AFTER email;
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_expiry DATETIME AFTER verification_token;

-- API Keys: add scope, token prefix for fast lookup, expiry, last used tracking
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS scope VARCHAR(20) DEFAULT 'full' AFTER name;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS token_prefix VARCHAR(10) AFTER scope;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS expires_at DATETIME AFTER token_prefix;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMP NULL AFTER expires_at;

-- Profiles: add updated_at timestamp
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP AFTER has_event_bonus;


-- 8. Event Codes (Bonus Slots)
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

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_bids_slot_status ON bids (slot_date, status);
CREATE INDEX IF NOT EXISTS idx_bids_user_slot ON bids (user_id, slot_date);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON api_keys (token_prefix, revoked);
CREATE INDEX IF NOT EXISTS idx_education_profile_type ON education (profile_id, type);
CREATE INDEX IF NOT EXISTS idx_profiles_user ON profiles (user_id);
