const express = require('express');

const User = require('../models/user');

// The signed-in person's own profile.
function meRoutes(auth) {
    const router = express.Router();
    router.use(auth);

    // Called after every sign-in: makes the profile the first time, and keeps the email in step
    // with the sign-in account.
    router.get('/', async (req, res) => {
        const { uid, email, name, picture } = req.auth;
        const user = await User.findOneAndUpdate(
            { _id: uid },
            {
                $set: { email },
                $setOnInsert: { displayName: name, photoURL: picture, activeWeddingId: null },
            },
            { upsert: true, new: true, runValidators: true },
        );
        res.json(user);
    });

    router.patch('/', async (req, res) => {
        const changes = {};
        if (typeof req.body?.displayName === 'string') changes.displayName = req.body.displayName;
        const user = await User.findByIdAndUpdate(req.auth.uid, { $set: changes }, { new: true, runValidators: true });
        if (!user) return res.status(404).json({ message: 'Profile not found. Please sign in again.' });
        return res.json(user);
    });

    return router;
}

module.exports = meRoutes;
