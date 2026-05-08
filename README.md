# Advanced Server-Side Development - Coursework

This repository contains the full implementation of the Alumni Influencers platform (CW1) and the University Analytics Dashboard (CW2).

## Project Structure

- **/cw1**: The core backend API handling user authentication, alumni profiles, developer keys, and event management.
- **/cw2**: The analytics dashboard providing interactive charts, filtering, and reporting for university administrators.

## Getting Started

### Prerequisites
- Node.js (v16+)
- MySQL Database

### Setup

1. **CW1 (Backend API)**
   - Navigate to `/cw1`
   - Install dependencies: `npm install`
   - Configure `.env` (DB details, secrets)
   - Import `database_schema.sql` into your MySQL instance.
   - Run the server: `node server.js`

2. **CW2 (Analytics Dashboard)**
   - Navigate to `/cw2`
   - Install dependencies: `npm install`
   - Configure `.env` (including the `CW1_API_KEY` from your developer portal)
   - Run the server: `node server.js`

## Key Features
- **Scoped API Permissions**: Granular access control (read:alumni, read:analytics, etc.).
- **Smart Filtering**: Advanced alumni search and reporting by programme, year, and industry.
- **Security**: Implementation of Helmet, CSRF protection, and rate limiting.
- **Interactive Insights**: Dynamic chart visualizations with CSV/PDF export.

---
Submitted for Advanced Server-Side Development module.
