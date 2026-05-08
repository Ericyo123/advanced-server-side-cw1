const nodemailer = require('nodemailer');
require('dotenv').config();

// Configure Nodemailer Transport (Ethereal for testing)
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: process.env.SMTP_PORT || 587,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
});

/**
 * Send email verification link to a newly registered user.
 */
const sendVerificationEmail = async (email, name, rawToken) => {
    const verifyUrl = `http://localhost:${process.env.PORT || 3002}/api/v1/auth/verify?token=${rawToken}`;
    
    try {
        const info = await transporter.sendMail({
            from: process.env.SMTP_FROM || '"Alumni Platform" <noreply@alumni-platform.com>',
            to: email,
            subject: 'Verify Your Alumni Account',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2>Welcome, ${name}!</h2>
                    <p>Thank you for registering on the Alumni Analytics Platform.</p>
                    <p>Your verification token is: <strong>${rawToken}</strong></p>
                    <p>Or click the link below:</p>
                    <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#6c5ce7;color:white;text-decoration:none;border-radius:6px;">Verify Account</a>
                    <p style="margin-top:20px;color:#888;">This link expires in 24 hours.</p>
                </div>
            `,
        });
        console.log('[Mail] Verification email sent:', info.messageId);
        if (info.messageId) {
            console.log('[Mail] Preview URL:', nodemailer.getTestMessageUrl(info));
        }
    } catch (err) {
        console.error('[Mail] Failed to send verification email:', err.message);
    }
};

/**
 * Send password reset link.
 */
const sendPasswordResetEmail = async (email, name, rawToken) => {
    try {
        const info = await transporter.sendMail({
            from: process.env.SMTP_FROM || '"Alumni Platform" <noreply@alumni-platform.com>',
            to: email,
            subject: 'Password Reset — Alumni Platform',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2>Password Reset</h2>
                    <p>Hello ${name}, we received a request to reset your password.</p>
                    <p>Your reset token is: <strong>${rawToken}</strong></p>
                    <p>Enter this token on the Reset Password page.</p>
                    <p style="margin-top:20px;color:#888;">This token expires in 1 hour. If you didn't request this, please ignore.</p>
                </div>
            `,
        });
        console.log('[Mail] Reset email sent:', info.messageId);
    } catch (err) {
        console.error('[Mail] Failed to send reset email:', err.message);
    }
};

module.exports = { sendVerificationEmail, sendPasswordResetEmail };
