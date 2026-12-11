import crypto from 'crypto';
import { User, Setting, UserSkill } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { signToken } from '../utils/token.js';
import { sendEmail, emailLayout, emailEnabled } from '../utils/email.js';
import { uploadAvatar } from '../services/uploadService.js';
import { profileCompletion } from '../utils/helpers.js';
import config from '../config/env.js';

async function authPayload(user) {
  const [teachCount, learnCount] = await Promise.all([
    UserSkill.countDocuments({ user: user._id, type: 'teach' }),
    UserSkill.countDocuments({ user: user._id, type: 'learn' }),
  ]);
  return { ...user.toJSON(), profileCompletion: profileCompletion(user, teachCount, learnCount) };
}

// POST /api/auth/register  (multipart/form-data; profileImage optional)
export const register = asyncHandler(async (req, res) => {
  const settings = await Setting.get();
  if (!settings.allowRegistrations) throw ApiError.forbidden('New registrations are temporarily closed.');

  const { name, email, password } = req.body;
  if (await User.exists({ email: email.toLowerCase() })) throw ApiError.conflict('An account with this email already exists');

  // Role is never taken from the request: public sign-ups are always "user".
  const user = new User({ name, email, password, role: 'user' });
  if (req.file) user.profileImage = await uploadAvatar(req.file);
  await user.save();

  res.status(201).json({ success: true, token: signToken(user._id), user: await authPayload(user) });
});

// POST /api/auth/login
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid email or password');
  if (user.status === 'suspended') throw ApiError.forbidden('Your account has been suspended. Please contact support.');

  user.lastSeen = new Date();
  await user.save({ validateBeforeSave: false });
  res.json({ success: true, token: signToken(user._id), user: await authPayload(user) });
});

// GET /api/auth/me
export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: await authPayload(req.user) });
});

// POST /api/auth/logout  (JWT is stateless; client discards the token)
export const logout = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { lastSeen: new Date() });
  res.json({ success: true, message: 'Logged out' });
});

// POST /api/auth/forgot-password
export const forgotPassword = asyncHandler(async (req, res) => {
  const generic = { success: true, message: 'If an account exists for that email, a reset link has been sent.' };
  const user = await User.findOne({ email: req.body.email.toLowerCase() });
  if (!user) return res.json(generic);

  const token = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });
  const resetUrl = `${config.clientUrls[0]}/reset-password/${token}`;

  await sendEmail({
    to: user.email,
    subject: 'Reset your SkillBridge password',
    text: `Reset your password (valid for 30 minutes): ${resetUrl}`,
    html: emailLayout(
      'Reset your password',
      `<p>Hi ${user.name},</p><p>Click the button below to choose a new password. This link expires in 30 minutes.</p>
       <p><a href="${resetUrl}" style="background:#6d28d9;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p>
       <p>If you didn't request this, you can ignore this email.</p>`
    ),
  });

  // Development convenience only: expose the link when no mail server is configured.
  if (!config.isProd && !emailEnabled) return res.json({ ...generic, devResetUrl: resetUrl });
  res.json(generic);
});

// POST /api/auth/reset-password/:token
export const resetPassword = asyncHandler(async (req, res) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user = await User.findOne({ resetPasswordToken: hashed, resetPasswordExpires: { $gt: new Date() } }).select(
    '+resetPasswordToken +resetPasswordExpires'
  );
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired');

  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  res.json({ success: true, message: 'Password updated. You can now log in.', token: signToken(user._id), user: await authPayload(user) });
});

// PUT /api/auth/change-password
export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  user.password = req.body.newPassword;
  await user.save();
  res.json({ success: true, message: 'Password changed', token: signToken(user._id) });
});
