const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');

const User = require('../models/user');

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128; // bcrypt only reads the first 72 bytes; this keeps hashing quick

// Sign-up and sign-in. Each answer is { token, user }; the site keeps the token and sends it back.
function authRoutes(config, tokens, verifyGoogle) {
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
        if (!ok) {
            const googleOnly = user && !user.passwordHash;
            return res.status(401).json({
                message: googleOnly
                    ? 'This account signs in with Google. Please use the Google button.'
                    : 'That email and password don\u2019t match an account.',
            });
        }
        return signedIn(res, user);
    });

    // "Sign in with Google": only when GOOGLE_CLIENT_ID is set.
    router.post('/google', async (req, res) => {
        if (!verifyGoogle) return res.status(404).json({ message: 'Google sign-in isn\u2019t set up.' });
        let google;
        try {
            google = await verifyGoogle(text(req.body?.credential));
        } catch {
            return res.status(401).json({ message: 'Google sign-in didn\u2019t work. Please try again.' });
        }
        let user = await User.findOne({ googleId: google.googleId });
        if (!user) {
            // Emails aren't checked at sign-up, so a password account with this email may not belong
            // to this person. It isn't joined to their Google sign-in; they use its password instead.
            if (await User.exists({ email: google.email })) {
                return res.status(409).json({
                    message: 'That email address already has a TogetherPlan password. Please sign in with it.',
                });
            }
            user = await User.create({
                email: google.email,
                googleId: google.googleId,
                displayName: google.name,
                photoURL: google.picture,
            });
            return signedIn(res, user, 201);
        }
        return signedIn(res, user);
    });

    return router;
}

module.exports = authRoutes;
