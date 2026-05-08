const { body, query, param } = require('express-validator');

/**
 * Centralized validation rules for all API endpoints.
 * Organized by feature area for clean separation of concerns.
 */

// - Auth Validations -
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

// - Profile Validations -
const profileValidation = [
    body('bio').optional({ checkFalsy: true }).trim().escape(),
    body('linkedin_url').optional({ checkFalsy: true }).isURL().withMessage('Please provide a valid LinkedIn URL.'),
    body('education.*.title').optional().trim().escape(),
    body('education.*.institution').optional().trim().escape(),
    body('employment.*.company').optional().trim().escape(),
    body('employment.*.title').optional().trim().escape(),
];

// - Analytics Validations -
const analyticsQueryValidation = [
    query('programme').optional().trim().escape(),
    query('year_from').optional().isInt({ min: 2000, max: 2030 }).withMessage('year_from must be a valid year.'),
    query('year_to').optional().isInt({ min: 2000, max: 2030 }).withMessage('year_to must be a valid year.'),
    query('industry').optional().trim().escape(),
];

// - Export Validations -
const exportQueryValidation = [
    query('programme').optional().trim().escape(),
    query('year_from').optional().isInt({ min: 2000, max: 2030 }),
    query('year_to').optional().isInt({ min: 2000, max: 2030 }),
    query('industry').optional().trim().escape(),
    query('type').optional().isIn(['certification', 'degree', 'course', 'licence']),
];

// - Filter Preset Validations -
const presetValidation = [
    body('name').trim().escape().notEmpty().withMessage('Preset name is required.'),
    body('filters').isObject().withMessage('Filters must be a valid object.'),
];

// - API Key Validations -
const apiKeyValidation = [
    body('name').trim().escape().notEmpty().withMessage('Key name is required.'),
    body('scope').optional().isIn(['full', 'read:alumni', 'read:analytics', 'read:donations', 'read:alumni_of_day'])
        .withMessage('Invalid scope. Allowed: full, read:alumni, read:analytics, read:donations, read:alumni_of_day'),
];

module.exports = {
    registerValidation,
    loginValidation,
    resetValidation,
    profileValidation,
    analyticsQueryValidation,
    exportQueryValidation,
    presetValidation,
    apiKeyValidation,
};
