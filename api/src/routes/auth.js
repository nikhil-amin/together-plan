const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');

const User = require('../models/user');

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128; // bcrypt only reads the first 72 bytes; this keeps hashing quick

// Sign-up and sign-in. Each answer is { token, user }; the site keeps the token and sends it back.
function authRoutes(config, tokens) {
    const router = express.Router();

    // Slows down password guessing. Counted per address (API Gateway passes the caller's on).
    router.use(
        rateLimit({
            windowMs: 15 * 60 * 1000,
            limit: config.authAttemptLimit,
            standardHeaders: 'draft-8',
            legacyHeaders: false,
            message: { message: 'Too many sign-in attempts. Please wait 15 minutes and try again.' },
        }),
    );

    const signedIn = async (res, user, status = 200) =>
        res.status(status).json({ token: await tokens.sign(user._id), user });

    const text = (value) => (typeof value === 'string' ? value : '');

    router.post('/register', async (req, res) => {
        const displayName = text(req.body?.displayName).trim();
        const email = text(req.body?.email).trim().toLowerCase();
        const password = text(req.body?.password);
        if (displayName.length < 2) return res.status(422).json({ message: 'Please enter your name.' });
        if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
            return res.status(422).json({ message: `Passwords need ${MIN_PASSWORD} to ${MAX_PASSWORD} characters.` });
        }
        if (await User.exists({ email })) {
            return res.status(409).json({ message: 'That email address already has an account. Please sign in.' });
        }
        const user = await User.create({ displayName, email, passwordHash: await bcrypt.hash(password, 12) });
        return signedIn(res, user, 201);
    });

    router.post('/login', async (req, res) => {
        const email = text(req.body?.email).trim().toLowerCase();
        const password = text(req.body?.password);
        const user = email ? await User.findOne({ email }).select('+passwordHash') : null;
        // The same answer for an unknown email and a wrong password, so emails can't be probed.
        const ok = user?.passwordHash && password.length <= MAX_PASSWORD && (await bcrypt.compare(password, user.passwordHash));
        if (!ok) return res.status(401).json({ message: 'That email and password don\u2019t match an account.' });
        return signedIn(res, user);
    });

    return router;
}

module.exports = authRoutes;
