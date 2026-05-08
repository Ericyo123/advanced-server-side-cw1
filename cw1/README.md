# Alumni Influencer Platform

A secure, layered Node.js/Express.js web API for alumni networking, profile management, and daily influencer selection via a blind bidding system.

## Features
- **Secure Authentication**: JWT-based session management with Bearer token protection for API endpoints.
- **Identity Attribution**: Full audit logs for every API call, capturing client IP addresses for total accountability.
- **Role-Based Access Control (RBAC)**: Distinct permissions for Alumni and Developers.
- **Modern "Glassmorphism" UI**: A premium, responsive Single Page Application (SPA) interface.
- **Profile Management**: Rich digital resumes with biography, LinkedIn integration, categorized education history, and employment tracking.
- **Blind Bidding System**: Alumni bid to become the "Alumnus of the Day".
- **Automated Tasks**: Daily winner selection and monthly appearance resets using `node-cron`.
- **Developer Hub**: Public-facing developer surface for API key management and security auditing.
- **CSRF Protection**: Native defense against Cross-Site Request Forgery for all form submissions.

## Tech Stack
- **Frontend**: HTML5, CSS3 (Modern Glassmorphism Design System), Vanilla JavaScript (SPA Architecture).
- **Backend**: Node.js, Express.js.
- **Database**: MySQL (3NF Normalized Schema).
- **Security**: Helmet.js, CORS, Rate Limiting (Express-Rate-Limit), JWT, Bcrypt hashing.
- **Documentation**: Professional Interactive Swagger UI and structured Markdown documents.

## System Documentation
Comprehensive technical documentation is provided in the `docs/` directory:
- [CW1 Architecture Details](./docs/cw1/architecture.md)
- [CW2 Architecture Details](./docs/cw2/architecture.md)
- [Database Schema (3NF)](./docs/database_schema.md)
- [CW1 API Endpoints](./docs/cw1/api_endpoints.md)
- [CW2 API Endpoints](./docs/cw2/api_endpoints.md)

## Quick Start Guide

### 1. Project Directory
Open your terminal (Command Prompt, PowerShell, or Bash) and navigate to the root directory of the project:
`cd w1928012_Advancedserver_CW1`

### 2. Database Initialization
1.  Ensure **MySQL** (XAMPP/WAMP) is running.
2.  Create a new database named `alumni_db`.
3.  Import the schema from the file: `database_schema.sql`.

### 3. Environment Setup
1.  Rename `.env.example` to `.env`.
2.  Open `.env` and enter your database `DB_USER` and `DB_PASS`.

### 4. Installation & Execution
Run these two commands in your terminal:
```bash
npm install   # Downloads the required security and backend libraries
npm start     # Launches the CW1 main server on http://localhost:3001
```

### 5. Running the Analytics Dashboard (CW2)
To run the CW2 Dashboard concurrently:
1. Open a **second terminal** window.
2. Navigate to the `cw2/` folder: `cd cw2`
3. Configure your `cw2/.env` file.
4. Run:
```bash
npm install
npm start     # Launches the CW2 server on http://localhost:3002
```

## API Documentation
Once the server is running, visit:
`http://localhost:3001/api-docs`

## Security Overview
- **Registration**: Public registration is restricted to `alumni` roles only (requires university email).
- **Endpoint Protection**: All sensitive endpoints, including the "Featured Alumnus" data, require a valid Bearer token.
- **Data Integrity**: All multi-table updates (like Profile editing) are wrapped in atomic database transactions.
- **Auditing**: Token usage and endpoint access are logged in the `usage_logs` table for administrative review.

## Administrative Tools

### Creating Developer Accounts
Public registration is restricted to `alumni` roles. To create a developer account for testing or integration:
```bash
node src/scripts/create_developer.js "Dev Name" "dev@university.ac.uk" "securepassword123!"
```
This utility will create a verified developer account and initiate their profile automatically.

## Security & Token Policy

| Token Type | Expiration | Description |
| :--- | :--- | :--- |
| **Login Session (JWT)** | 7 Days | Standard access to the alumni/developer dashboards. |
| **API Key (Permanent)** | 90 Days | Long-term integration keys for developers. |
| **Verification Token** | 24 Hours | Link validity for new account activation. |
| **Password Reset** | 1 Hour | Valid window for recovery link usage. |

*Note: All multi-table updates use database transactions to ensure zero data corruption.*
