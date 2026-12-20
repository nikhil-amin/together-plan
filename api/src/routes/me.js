const express = require('express');

const User = require('../models/user');

// The signed-in person's own profile.
function meRoutes(auth) {
    const router = express.Router();
    router.use(auth);

    router.get('/', async (req, res) => {
        const user = await User.findById(req.auth.uid);
        // A token for an account that's gone counts as signed out.
        if (!user) return res.status(401).json({ message: 'Please sign in again.' });
        return res.json(user);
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
