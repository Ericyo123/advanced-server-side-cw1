try {
    const express = require('express');
    const cors = require('cors');
    const morgan = require('morgan');
    const helmet = require('helmet');
    const session = require('express-session');
    const rateLimit = require('express-rate-limit');
    const cron = require('node-cron');
    const fs = require('fs');
    const path = require('path');
    require('dotenv').config();

    // Config / Services
    const WinnerService = require('./src/services/winnerService');
    const apiRoutes = require('./src/routes/api');
    const analyticsRoutes = require('./src/routes/analytics');

    // Swagger Documentation
    const swaggerUi = require('swagger-ui-express');
    const swaggerJsdoc = require('swagger-jsdoc');

    const app = express();
    const PORT = process.env.PORT || 3001;

    // Swagger Config
    const swaggerOptions = {
        definition: {
            openapi: '3.0.0',
            info: {
                title: 'Alumni Influencers API',
                version: '1.2.0',
                description: 'Secure interactive API Documentation for the Alumni Network & Bidding Platform. Access to most endpoints requires a Bearer JWT or Developer API Key.',
            },
            servers: [
                { url: '/api/v1', description: 'Production API Gateway' },
            ],
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                        description: 'Enter JWT or Persistent API Key'
                    },
                },
            },
        },
        apis: ['./src/controllers/*.js', './src/routes/*.js'],
    };

    const swaggerDocs = swaggerJsdoc(swaggerOptions);

    // Ensuring upload directory exists
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Security settings
    app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "script-src": ["'self'", "'unsafe-inline'"],
          "img-src": ["'self'", "data:", "blob:", "http://localhost:3001"],
        },
      },
      crossOriginResourcePolicy: { policy: "cross-origin" }
    }));

    app.use(cors({
      origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost', // Changed to match local setup
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }));

    // Rate limiter for auth routes
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 500, // Increased for development/demo
      message: { error: 'Too many requests, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false,
    });

    // General API rate limiter
    const generalLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 1000, // Increased for development/demo
      message: { error: 'Too many requests.' },
    });

    app.use(morgan('dev'));
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Logging and parsing
    app.use(session({
      secret: process.env.SESSION_SECRET || 'fallback-secret-change-this',
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 3600000,
        sameSite: 'strict',
      },
    }));

    // Simple Custom CSRF Middleware
    // Generates a token if one doesn't exist, and verifies it for non-GET requests.
    app.use((req, res, next) => {
        if (!req.session.csrfToken) {
            req.session.csrfToken = require('crypto').randomBytes(32).toString('hex');
        }

        const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
        if (safeMethods.includes(req.method)) return next();

        // Skip CSRF for pure API calls (using Bearer tokens) as they are inherently CSRF-protected
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) return next();

        // Skip CSRF for initial authentication entry points (Login/Register) 
        // as no session/token exists yet for the client.
        const isAuthEntry = req.originalUrl.includes('/auth/login') || req.originalUrl.includes('/auth/register');
        if (isAuthEntry) return next();

        const clientToken = req.headers['x-csrf-token'];
        if (clientToken === req.session.csrfToken) {
            return next();
        }

        // Log mismatch for debugging if needed
        // console.log(`[CSRF] Mismatch on ${req.method} ${req.originalUrl}. Expected: ${req.session.csrfToken}, Got: ${clientToken}`);

        res.status(403).json({ error: 'CSRF token mismatch or missing. Access denied.' });
    });

    // Endpoint to get CSRF token for the frontend
    app.get('/api/v1/csrf-token', (req, res) => {
        res.json({ csrfToken: req.session.csrfToken });
    });

    // Serve Static Files (Platform UI)
    app.use(express.static(path.join(__dirname, './')));
    app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

    // Interactive API Documentation
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

    // Routes
    app.use('/api/v1/auth', authLimiter); // Apply strictly to auth
    app.use('/api/v1', generalLimiter, apiRoutes);
    app.use('/api/v1/analytics', analyticsRoutes);

    // Root Redirect (Default to index.html served via static middleware)
    // app.get('/', (req, res) => res.json({ message: 'Alumni Platform API v1 (Express.js) is active.' }));

    // - DAILY CRON: Winner Selection -
    // Runs every night at midnight (00:00) to select the highest bidder for that day.
    // The winner's profile becomes the "Alumni of the Day" for the next 24 hours.
    cron.schedule('0 0 * * *', async () => {
        console.log('[Cron] Running daily winner selection...');
        try {
            const result = await WinnerService.processWinners();
            console.log('[Cron] Winner selected:', result);
        } catch (err) {
            console.error('[Cron] Failed to process winners:', err);
        }
    });

    // - MONTHLY CRON: Reset Appearance Count -
    // Runs on the 1st of every month at midnight.
    // Resets appearances_this_month to 0 so alumni can compete fresh each month.
    // Also resets the event bonus (has_event_bonus) — alumni must re-verify each month.
    cron.schedule('0 0 1 * *', async () => {
        console.log('[Cron] Running monthly appearance count and bonus reset...');
        try {
            const db = require('./src/config/db');
            await db.execute('UPDATE profiles SET appearances_this_month = 0, has_event_bonus = 0');
            console.log('[Cron] Monthly reset completed — appearance counts and event bonuses cleared.');
        } catch (err) {
            console.error('[Cron] Failed to run monthly reset:', err);
        }
    });


    // Global Error Handler
    app.use((err, req, res, next) => {
        console.error('Unhandled error:', err.stack);
        res.status(500).json({ error: 'Something went wrong on the server.' });
    });

    // 404 handler
    app.use((req, res) => {
        res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
    });

    // Server Initialization
    app.listen(PORT, () => {
        console.log(`[Express] Backend server running at http://localhost:${PORT}`);
        console.log(`[Express] Using DB: ${process.env.DB_NAME}`);
    });
} catch (err) {
    console.error('SERVER_START_FATAL_ERROR:', err.message);
    console.error(err.stack);
    process.exit(1);
}

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
