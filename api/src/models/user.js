const mongoose = require('mongoose');

// One record per person who has signed in. _id is their Firebase user ID (uid).
const userSchema = new mongoose.Schema(
    {
        _id: { type: String, required: true },
        email: { type: String, default: null, maxlength: 320 },
        displayName: { type: String, default: null, trim: true, maxlength: 80 },
        photoURL: { type: String, default: null, maxlength: 2048 },
        activeWeddingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wedding', default: null },
    },
    { timestamps: true, versionKey: false },
);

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
