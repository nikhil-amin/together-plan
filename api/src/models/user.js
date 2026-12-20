const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

// One record per person. _id is a random id, used in plans and tasks as the person's uid.
// People sign in with an email and password, with Google, or both (same email).
const userSchema = new mongoose.Schema(
    {
        _id: { type: String, default: () => randomUUID() },
        email: {
            type: String,
            required: [true, 'Please enter your email address.'],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 320,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address.'],
        },
        passwordHash: { type: String, select: false },
        googleId: { type: String, select: false },
        displayName: { type: String, default: null, trim: true, maxlength: 80 },
        photoURL: { type: String, default: null, maxlength: 2048 },
        activeWeddingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wedding', default: null },
    },
    { timestamps: true, versionKey: false },
);

userSchema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } });

userSchema.set('toJSON', {
    transform: (doc, ret) => ({
        uid: ret._id,
        email: ret.email,
        displayName: ret.displayName,
        photoURL: ret.photoURL,
        activeWeddingId: ret.activeWeddingId ? String(ret.activeWeddingId) : null,
    }),
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
