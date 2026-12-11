import jwt from 'jsonwebtoken';
import config from '../config/env.js';

// Only the user id is stored in the token; the role is always re-read from the database.
export const signToken = (userId) => jwt.sign({ id: String(userId) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
export const verifyToken = (token) => jwt.verify(token, config.jwtSecret);
