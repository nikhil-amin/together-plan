const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');

const User = require('../models/user');
const Wedding = require('../models/wedding');
const Task = require('../models/task');
const { newShareCode, normalizeShareCode } = require('../share-code');

const { MAX_PARTNERS } = Wedding;

function weddingRoutes(auth, config) {
    const router = express.Router();
    router.use(auth);

    // Joining by code is the one place a guess could get someone into another couple's plan,
    // so tries are limited per signed-in person.
    const joinLimit = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: config.joinAttemptLimit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        keyGenerator: (req) => req.auth.uid,
        message: { message: 'Too many tries. Please wait 15 minutes and try again.' },
    });

    // Only these task fields can be set by the browser.
    const taskFields = (body, wedding) => {
        const fields = {};
        if (body.title !== undefined) fields.title = body.title;
        if (body.description !== undefined) fields.description = body.description ?? '';
        if (body.deadline !== undefined) fields.deadline = body.deadline;
        if (body.status !== undefined) fields.status = body.status;
        if (body.assignedTo !== undefined) {
            if (!Array.isArray(body.assignedTo) || !body.assignedTo.every((id) => wedding.hasPartner(id))) {
                const err = new Error('Tasks can only be assigned to the people in this plan.');
                err.status = 422;
                throw err;
            }
            fields.assignedTo = [...new Set(body.assignedTo)];
        }
        return fields;
    };

    // Loads the wedding plan and checks the signed-in person is in it.
    const loadWedding = async (req, res, next) => {
        if (!mongoose.isValidObjectId(req.params.weddingId)) {
            return res.status(404).json({ message: 'Wedding plan not found.' });
        }
        const wedding = await Wedding.findById(req.params.weddingId);
        if (!wedding || !wedding.hasPartner(req.auth.uid)) {
            // The same answer either way, so ids of other couples' plans can't be probed.
            return res.status(404).json({ message: 'Wedding plan not found.' });
        }
        req.wedding = wedding;
        return next();
    };

    const loadTask = async (req, res, next) => {
        if (!mongoose.isValidObjectId(req.params.taskId)) return res.status(404).json({ message: 'Task not found.' });
        const task = await Task.findOne({ _id: req.params.taskId, weddingId: req.wedding._id });
        if (!task) return res.status(404).json({ message: 'Task not found.' });
        req.task = task;
        return next();
    };

    // Start a new plan. The person who makes it owns it.
    router.post('/', async (req, res) => {
        const { uid } = req.auth;
        let wedding;
        for (let attempt = 0; !wedding; attempt++) {
            try {
                wedding = await Wedding.create({
                    ownerId: uid,
                    partnerIds: [uid],
                    weddingDate: req.body?.weddingDate,
                    shareCode: newShareCode(),
                });
            } catch (err) {
                // A clash with an existing share code is very unlikely; pick another one.
                if (err.code !== 11000 || attempt >= 4) throw err;
            }
        }
        await User.updateOne({ _id: uid }, { $set: { activeWeddingId: wedding._id } });
        res.status(201).json(wedding);
    });

    // Join a partner's plan with its share code.
    router.post('/join', joinLimit, async (req, res) => {
        const { uid } = req.auth;
        const shareCode = normalizeShareCode(req.body?.shareCode);
        if (!shareCode) return res.status(422).json({ message: 'A share code is 6 letters and numbers.' });

        let wedding = await Wedding.findOne({ shareCode });
        if (!wedding) return res.status(404).json({ message: 'No wedding plan has that code. Please check it and try again.' });

        if (!wedding.hasPartner(uid)) {
            // Only adds the person while there is still room, even if two people join at once.
            wedding = await Wedding.findOneAndUpdate(
                // sanitizeFilter would strip $exists, so it's marked as written by us, not by the request.
                { _id: wedding._id, [`partnerIds.${MAX_PARTNERS - 1}`]: mongoose.trusted({ $exists: false }) },
                { $addToSet: { partnerIds: uid } },
                { new: true },
            );
            if (!wedding) return res.status(409).json({ message: 'This wedding plan already has two people.' });
        }
        await User.updateOne({ _id: uid }, { $set: { activeWeddingId: wedding._id } });
        return res.json(wedding);
    });

    router.get('/:weddingId', loadWedding, (req, res) => res.json(req.wedding));

    router.patch('/:weddingId', loadWedding, async (req, res) => {
        if (req.body?.weddingDate !== undefined) req.wedding.weddingDate = req.body.weddingDate;
        res.json(await req.wedding.save());
    });

    // The names of the people in the plan, for showing who a task is assigned to.
    router.get('/:weddingId/partners', loadWedding, async (req, res) => {
        const users = await User.find({ _id: mongoose.trusted({ $in: req.wedding.partnerIds }) });
        res.json(users);
    });

    // A partner leaves; the owner deletes the plan instead.
    router.post('/:weddingId/leave', loadWedding, async (req, res) => {
        const { uid } = req.auth;
        if (req.wedding.ownerId === uid) {
            return res.status(409).json({ message: 'As the owner, you can delete the plan instead of leaving it.' });
        }
        await Wedding.updateOne({ _id: req.wedding._id }, { $pull: { partnerIds: uid } });
        await Task.updateMany({ weddingId: req.wedding._id }, { $pull: { assignedTo: uid } });
        await User.updateOne({ _id: uid, activeWeddingId: req.wedding._id }, { $set: { activeWeddingId: null } });
        return res.status(204).end();
    });

    // The owner deletes the plan with all its tasks.
    router.delete('/:weddingId', loadWedding, async (req, res) => {
        if (req.wedding.ownerId !== req.auth.uid) {
            return res.status(403).json({ message: 'Only the person who made the plan can delete it.' });
        }
        await Task.deleteMany({ weddingId: req.wedding._id });
        await User.updateMany({ activeWeddingId: req.wedding._id }, { $set: { activeWeddingId: null } });
        await req.wedding.deleteOne();
        return res.status(204).end();
    });

    router.get('/:weddingId/tasks', loadWedding, async (req, res) => {
        res.json(await Task.find({ weddingId: req.wedding._id }).sort({ deadline: 1, _id: 1 }));
    });

    router.post('/:weddingId/tasks', loadWedding, async (req, res) => {
        const task = await Task.create({
            status: 'pending',
            ...taskFields(req.body ?? {}, req.wedding),
            weddingId: req.wedding._id,
            createdBy: req.auth.uid,
        });
        res.status(201).json(task);
    });

    router.patch('/:weddingId/tasks/:taskId', loadWedding, loadTask, async (req, res) => {
        req.task.set(taskFields(req.body ?? {}, req.wedding));
        res.json(await req.task.save());
    });

    router.delete('/:weddingId/tasks/:taskId', loadWedding, loadTask, async (req, res) => {
        await req.task.deleteOne();
        res.status(204).end();
    });

    return router;
}

module.exports = weddingRoutes;
