const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { body } = require('express-validator');

// Validation rules
const registerValidation = [
  body('name').trim().escape().notEmpty().withMessage('Name is required.'),
  body('email')
    .isEmail().withMessage('Please provide a valid email address.')
    .normalizeEmail()
    .matches(/@[a-zA-Z0-9-.]+\.(ac\.[a-z]{2,}|edu|university\.\w+)$/)
    .withMessage('Only university email addresses are allowed (e.g. @uow.ac.uk, @iit.ac.lk).'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
    .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter.')
    .matches(/[0-9]/).withMessage('Password must contain at least one number.')
    .matches(/[!@#$%^&*]/).withMessage('Password must contain at least one special character (!@#$%^&*).'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Valid email required.').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required.'),
];

const resetValidation = [
  body('token').notEmpty().withMessage('Reset token is required.'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
    .matches(/[A-Z]/).withMessage('Must contain uppercase letter.')
    .matches(/[0-9]/).withMessage('Must contain a number.'),
];

const profileValidation = [
  body('bio').optional({ checkFalsy: true }).trim().escape(),
  body('linkedin_url').optional({ checkFalsy: true }).isURL().withMessage('Please provide a valid LinkedIn URL (e.g. https://linkedin.com/in/username).'),
  body('education.*.title').trim().escape(),
  body('education.*.institution').trim().escape(),
  body('employment.*.company').trim().escape(),
  body('employment.*.title').trim().escape()
];

// Controllers
const AuthController = require('../controllers/authController');
const ProfileController = require('../controllers/profileController');
const BidController = require('../controllers/bidController');
const AlumniController = require('../controllers/alumniController');
const StatsController = require('../controllers/statsController');

// Middleware
const { authMiddleware, authorize, requirePermission } = require('../middleware/auth');

// Multer for Profile Image Uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, './uploads/'); },
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `${unique}${path.extname(file.originalname)}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPG, PNG and WEBP are allowed.'), false);
    }
  }
});

// - Auth Routes -
router.post('/auth/register', registerValidation, AuthController.register);
router.post('/auth/login', loginValidation, AuthController.login);
router.post('/auth/logout', AuthController.logout);
router.post('/auth/verify', AuthController.verify);
router.get('/auth/verify', AuthController.verify);
router.post('/auth/forgot_password', [
  body('email').isEmail().withMessage('Valid email required.').normalizeEmail()
], AuthController.forgotPassword);
router.post('/auth/reset_password', resetValidation, AuthController.resetPassword);
router.post('/auth/resend_verification', AuthController.resendVerification);
router.get('/auth/me', authMiddleware, (req, res) => {
    res.json({
        user: req.user,
        scope: req.apiToken ? (typeof req.apiToken.permissions === 'string' ? JSON.parse(req.apiToken.permissions).join(',') : (req.apiToken.permissions || []).join(',')) : 'full'
    });
});


// - Profile Routes (Protected - Alumni Only) -
router.get('/profiles/me', authMiddleware, authorize(['alumni']), ProfileController.getMe);
router.post('/profiles/update', authMiddleware, authorize(['alumni']), profileValidation, ProfileController.update);
router.post('/profiles/upload', authMiddleware, authorize(['alumni']), upload.single('image'), ProfileController.uploadImage);
router.post('/profiles/verify-event', authMiddleware, authorize(['alumni']), ProfileController.verifyEvent);
router.get('/profiles/completion', authMiddleware, ProfileController.getCompletionStatus);

// - Per-Entry Education CRUD (Protected - Alumni Only) -
router.patch('/education/:id', authMiddleware, authorize(['alumni']), ProfileController.updateEducation);
router.delete('/education/:id', authMiddleware, authorize(['alumni']), ProfileController.deleteEducation);

// - Per-Entry Employment CRUD (Protected - Alumni Only) -
router.patch('/employment/:id', authMiddleware, authorize(['alumni']), ProfileController.updateEmployment);
router.delete('/employment/:id', authMiddleware, authorize(['alumni']), ProfileController.deleteEmployment);

// - Bidding Routes (Protected - Alumni Only) -
router.post('/bids/place', authMiddleware, authorize(['alumni']), BidController.place);
router.get('/bids/status', authMiddleware, authorize(['alumni']), BidController.status);
router.get('/bids/mine', authMiddleware, authorize(['alumni']), BidController.mine);
router.get('/bids/tomorrow', authMiddleware, authorize(['alumni']), BidController.tomorrow);
router.delete('/bids/:id', authMiddleware, authorize(['alumni']), BidController.cancel);

// - Alumni Routes (Requires Bearer Token) -
router.get('/featured', authMiddleware, requirePermission('read:alumni_of_day'), AlumniController.featured);
router.get('/alumni', authMiddleware, requirePermission('read:alumni'), AlumniController.list);
router.get('/alumni/day', authMiddleware, requirePermission('read:alumni_of_day'), AlumniController.getAlumniOfDay);

// - Developer Hub (Protected - Developer Only) -
router.get('/stats/keys', authMiddleware, authorize(['developer']), StatsController.keys);
router.get('/stats/usage', authMiddleware, authorize(['developer']), StatsController.usage);
router.post('/stats/generate', authMiddleware, authorize(['developer']), StatsController.generate);
router.post('/auth/revoke', authMiddleware, authorize(['developer']), StatsController.revoke);

module.exports = router;
