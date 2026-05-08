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

    // Swagger Documentation
    const swaggerUi = require('swagger-ui-express');
    const swaggerJsdoc = require('swagger-jsdoc');

    const app = express();
    const PORT = process.env.PORT || 3002;

    // Swagger Config
    const swaggerOptions = {
        definition: {
            openapi: '3.0.0',
            info: {
                title: 'Alumni Analytics & Intelligence Dashboard API',
                version: '2.0.0',
                description: 'CW2 — University Analytics Dashboard with granular API key scoping, interactive visualizations, and CSV/PDF export.',
            },
            servers: [
                { url: '/api/v1', description: 'API Gateway' },
            ],
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                        description: 'Enter JWT or Persistent API Key (scope-restricted)'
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

    // Global Middleware
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                ...helmet.contentSecurityPolicy.getDefaultDirectives(),
                "script-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
                "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
                "font-src": ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
                "img-src": ["'self'", "data:", "blob:", `http://localhost:${PORT}`],
            },
        },
        crossOriginResourcePolicy: { policy: "cross-origin" }
    }));

    app.use(cors({
        origin: process.env.ALLOWED_ORIGINS?.split(',') || `http://localhost:${PORT}`,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    }));

    // Rate Limiters
    const authLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 500, // Increased for development
        message: { error: 'Too many requests, please try again later.' },
        standardHeaders: true,
        legacyHeaders: false,
    });

    const generalLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 1000, // Increased for development
        message: { error: 'Too many requests.' },
    });

    app.use(morgan('dev'));
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ limit: '50mb', extended: true }));

    // -
    // SESSION & CSRF
    // -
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

    // CSRF Protection
    app.use((req, res, next) => {
        if (!req.session.csrfToken) {
            req.session.csrfToken = require('crypto').randomBytes(32).toString('hex');
        }

        const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
        if (safeMethods.includes(req.method)) return next();

        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) return next();

        const isAuthEntry = req.originalUrl.includes('/auth/login') || 
                            req.originalUrl.includes('/auth/register') ||
                            req.originalUrl.includes('/auth/forgot-password') ||
                            req.originalUrl.includes('/auth/reset-password');
        if (isAuthEntry) return next();

        const clientToken = req.headers['x-csrf-token'];
        if (clientToken === req.session.csrfToken) return next();

        res.status(403).json({ error: 'CSRF token mismatch. Access denied.' });
    });

    // CSRF Token Endpoint
    app.get('/api/v1/csrf-token', (req, res) => {
        res.json({ csrfToken: req.session.csrfToken });
    });

    // Static Files
    app.use(express.static(path.join(__dirname, 'public')));
    app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

    // Swagger Docs
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

    // Routes
    app.use('/api/v1/auth', authLimiter);
    app.use('/api/v1', generalLimiter, apiRoutes);

    // - DAILY CRON: Winner Selection -
    cron.schedule('0 0 * * *', async () => {
        console.log('[Cron] Running daily winner selection...');
        try {
            const result = await WinnerService.processWinners();
            console.log('[Cron] Winner selected:', result);
        } catch (err) {
            console.error('[Cron] Failed:', err);
        }
    });

    // - MONTHLY CRON: Reset -
    cron.schedule('0 0 1 * *', async () => {
        console.log('[Cron] Running monthly reset...');
        try {
            const db = require('./src/config/db');
            await db.execute('UPDATE profiles SET appearances_this_month = 0, has_event_bonus = 0');
            console.log('[Cron] Monthly reset completed.');
        } catch (err) {
            console.error('[Cron] Failed:', err);
        }
    });

    // Global Error Handler
    app.use((err, req, res, next) => {
        console.error('Unhandled error:', err.stack);
        res.status(500).json({ error: 'Something went wrong on the server.' });
    });

    // 404 Handler
    app.use((req, res) => {
        res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
    });

    // Server Start
    app.listen(PORT, () => {
        console.log(`\n╔══════════════════════════════════════════════════╗`);
        console.log(`║  Alumni Analytics Dashboard — CW2                ║`);
        console.log(`║  Server:    http://localhost:${PORT}                ║`);
        console.log(`║  API Docs:  http://localhost:${PORT}/api-docs       ║`);
        console.log(`║  Database:  ${process.env.DB_NAME || 'alumni_db_cw2'}                     ║`);
        console.log(`╚══════════════════════════════════════════════════╝\n`);
    });
} catch (err) {
    console.error('SERVER_START_FATAL_ERROR:', err.message);
    console.error(err.stack);
    process.exit(1);
}

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
