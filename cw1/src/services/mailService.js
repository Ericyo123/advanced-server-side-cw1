const nodemailer = require('nodemailer');
require('dotenv').config();

// Configuration prioritized: 1. Host/Port (.env) 2. Service (Gmail default)
const transporterConfig = process.env.EMAIL_HOST 
  ? {
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT || 587,
      secure: process.env.EMAIL_PORT == 465, // true for 465, false for others
      auth: {
        user: process.env.EMAIL_USER || process.env.SMTP_USER,
        pass: process.env.EMAIL_PASS || process.env.SMTP_PASS
      }
    }
  : {
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER || process.env.SMTP_USER,
        pass: process.env.EMAIL_PASS || process.env.SMTP_PASS
      }
    };

const transporter = nodemailer.createTransport(transporterConfig);

// Helper to actually send the email or fallback to console if not configured
async function dispatchEmail(to, subject, body) {
  const mailUser = process.env.EMAIL_USER || process.env.SMTP_USER;
  const mailPass = process.env.EMAIL_PASS || process.env.SMTP_PASS;

  if (!mailUser || !mailPass) {
    console.log('\n' + '📧 '.repeat(10) + ' EMAIL SIMULATION MODE ' + ' 📧'.repeat(10));
    console.log(`[MailService] TO:      ${to}`);
    console.log(`[MailService] SUBJECT: ${subject}`);
    console.log(`[MailService] CONTENT: \n${body}`);
    console.log('-'.repeat(60));
    console.log('⚠️ TIP: To send real emails, enter your credentials in the .env file.');
    console.log('='.repeat(60) + '\n');
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: `"Alumni Platform" <${mailUser}>`,
      to: to,
      subject: subject,
      text: body
    });
    console.log(`[MailService] ✅ EMAIL SENT SUCCESSFULLY to ${to} (ID: ${info.messageId})`);
  } catch (error) {
    console.error(`[MailService] ❌ FAILED to send email to ${to}: ${error.message}`);
    // Fallback log for dev-friendliness if SMTP fails
    console.log('\n[BACKUP LOG] Email Content:\n', body, '\n');
  }
}

// -
// SEND VERIFICATION EMAIL
// -
async function sendVerificationEmail(toEmail, name, token) {
  const verifyUrl = `${process.env.FRONTEND_URL}?verify_token=${token}`; // adjusted to map to index.html UI parameters correctly based on previous authController

  await dispatchEmail(
    toEmail,
    'Verify your Alumni Platform account',
    `Welcome to the platform, ${name}!\n\nClick the link below to verify your email address:\n${verifyUrl}\n\nThis link expires in 24 hours.\nIf you did not register, ignore this email.`
  );
}

// -
// SEND PASSWORD RESET EMAIL
// -
async function sendPasswordResetEmail(toEmail, name, token) {
  const resetUrl = `${process.env.FRONTEND_URL}?reset_token=${token}`;

  await dispatchEmail(
    toEmail,
    'Reset your Alumni Platform password',
    `Hi ${name},\n\nPassword Reset Request\n\nClick the link below to reset your password:\n${resetUrl}\n\nThis link expires in 1 hour and can only be used once.\nIf you did not request this, ignore this email.`
  );
}

// -
// SEND WINNER NOTIFICATION
// -
async function sendWinnerNotification(toEmail, firstName, amount) {
  await dispatchEmail(
    toEmail,
    '🎉 You are Alumni of the Day!',
    `Congratulations, ${firstName}!\n\nYour bid of £${amount} won today's featured slot.\nYour profile is now displayed as Alumni of the Day on the platform.\nStudents across the university can now see your professional profile.`
  );
}

// -
// SEND LOSER NOTIFICATION
// -
async function sendLoserNotification(toEmail, firstName) {
  await dispatchEmail(
    toEmail,
    "Today's bidding result",
    `Hi ${firstName},\n\nUnfortunately your bid was not the highest today.\nTry again tomorrow — bids reset every day at midnight.`
  );
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWinnerNotification,
  sendLoserNotification,
};
