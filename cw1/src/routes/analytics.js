const express = require('express');
const router  = express.Router();
const { authMiddleware, requirePermission } = require('../middleware/auth');
const analyticsController = require('../controllers/analyticsController');

router.get('/summary',                authMiddleware, requirePermission('read:analytics'), analyticsController.summary);
router.get('/skills-gap',             authMiddleware, requirePermission('read:analytics'), analyticsController.skillsGap);
router.get('/employment-by-industry', authMiddleware, requirePermission('read:analytics'), analyticsController.employmentByIndustry);
router.get('/graduation-breakdown',   authMiddleware, requirePermission('read:analytics'), analyticsController.graduationBreakdown);
router.get('/certification-trends',   authMiddleware, requirePermission('read:analytics'), analyticsController.certificationTrends);
router.get('/career-pathways',        authMiddleware, requirePermission('read:analytics'), analyticsController.careerPathways);
router.get('/employment-growth',      authMiddleware, requirePermission('read:analytics'), analyticsController.employmentGrowth);
router.get('/salary-experience',      authMiddleware, requirePermission('read:analytics'), analyticsController.salaryVsExperience);
router.get('/programme-impact',       authMiddleware, requirePermission('read:analytics'), analyticsController.programmeImpact);
router.get('/top-employers',          authMiddleware, requirePermission('read:analytics'), analyticsController.topEmployers);
router.get('/geo-distribution',       authMiddleware, requirePermission('read:analytics'), analyticsController.geographicDistribution);
router.get('/usage-logs',            authMiddleware, requirePermission('read:analytics'), analyticsController.getUsageLogs);
router.get('/filters',               authMiddleware, requirePermission('read:analytics'), analyticsController.getFilterOptions);

module.exports = router;
