const express = require('express');
const router  = express.Router();
const AuthController = require('../controllers/authController');
const AlumniController = require('../controllers/alumniController');
const AnalyticsController = require('../controllers/analyticsController');
const ReportController = require('../controllers/reportController');
const ProfileController = require('../controllers/profileController');
const SystemController = require('../controllers/systemController');
const { authMiddleware } = require('../middleware/auth');
const { scopeGuard } = require('../middleware/scopeGuard');
const { 
    registerValidation, 
    loginValidation, 
    analyticsQueryValidation,
    exportQueryValidation,
    presetValidation
} = require('../middleware/validator');

// ══════════════════════════════════════════════════════════
// AUTHENTICATION ROUTES
// ══════════════════════════════════════════════════════════
router.post('/auth/register', registerValidation, AuthController.register);
router.post('/auth/login',    loginValidation,    AuthController.login);
router.get('/auth/me',        authMiddleware,     AuthController.me);
router.post('/auth/change-password', authMiddleware, AuthController.changePassword);
router.post('/auth/forgot-password', AuthController.forgotPassword);
router.post('/auth/reset-password',  AuthController.resetPassword);

// SYSTEM STATUS (Publicly accessible to the frontend)
router.get('/system/status', SystemController.status);

// ══════════════════════════════════════════════════════════
// PROFILE ROUTES
// ══════════════════════════════════════════════════════════
router.get('/profiles/me', authMiddleware, ProfileController.getMe);
router.get('/profiles/view', authMiddleware, scopeGuard('read:alumni'), ProfileController.getPublicProfile);
router.post('/profiles/update', authMiddleware, ProfileController.update);
router.post('/profiles/upload', authMiddleware, ProfileController.uploadImage);
router.get('/profiles/completion', authMiddleware, ProfileController.getCompletionStatus);

// ══════════════════════════════════════════════════════════
// ALUMNI DATA ROUTES (Scope-Protected: read:alumni)
// ══════════════════════════════════════════════════════════
router.get('/alumni', authMiddleware, scopeGuard('read:alumni'), AlumniController.list);

// ══════════════════════════════════════════════════════════
// ANALYTICS ROUTES (Scope-Protected: read:analytics)
// ══════════════════════════════════════════════════════════
router.get('/analytics/summary',               authMiddleware, scopeGuard('read:analytics'), AnalyticsController.summary);
router.get('/analytics/filters',               authMiddleware, scopeGuard('read:analytics'), AnalyticsController.filters);
router.get('/analytics/certification-trends',  authMiddleware, scopeGuard('read:analytics'), AnalyticsController.certificationTrends);
router.get('/analytics/industry-distribution', authMiddleware, scopeGuard('read:analytics'), AnalyticsController.industryDistribution);
router.get('/analytics/career-pathways',       authMiddleware, scopeGuard('read:analytics'), AnalyticsController.careerPathways);
router.get('/analytics/graduation-breakdown',  authMiddleware, scopeGuard('read:analytics'), AnalyticsController.graduationBreakdown);
router.get('/analytics/programme-impact',      authMiddleware, scopeGuard('read:analytics'), AnalyticsController.programmeImpact);
router.get('/analytics/top-skills',            authMiddleware, scopeGuard('read:analytics'), AnalyticsController.topSkills);
router.get('/analytics/employment-growth',     authMiddleware, scopeGuard('read:analytics'), AnalyticsController.employmentGrowth);
router.get('/analytics/salary-experience',     authMiddleware, scopeGuard('read:analytics'), AnalyticsController.salaryVsExperience);
router.get('/analytics/top-employers',         authMiddleware, scopeGuard('read:analytics'), AnalyticsController.topEmployers);
router.get('/analytics/geo-distribution',      authMiddleware, scopeGuard('read:analytics'), AnalyticsController.geographicDistribution);
router.get('/analytics/usage-logs',            authMiddleware, scopeGuard('read:analytics'), AnalyticsController.usageLogs);

// ══════════════════════════════════════════════════════════
// REPORTS & EXPORT ROUTES (Protected)
// ══════════════════════════════════════════════════════════
router.get('/reports/export/csv', authMiddleware, ReportController.exportCSV);
router.post('/reports/export/pdf', authMiddleware, scopeGuard('read:analytics'), ReportController.exportPDF);

// Filter Presets
router.post('/reports/presets', authMiddleware, presetValidation, ReportController.savePreset);
router.get('/reports/presets', authMiddleware, ReportController.listPresets);
router.delete('/reports/presets/:id', authMiddleware, ReportController.deletePreset);

router.get('/alumni/featured', authMiddleware, scopeGuard('read:alumni_of_day'), AnalyticsController.getAlumniOfDay);

module.exports = router;
