const mongoose = require('mongoose');

// A shared wedding plan. At most two people (the owner and a partner) are in it.
const MAX_PARTNERS = 2;

const weddingSchema = new mongoose.Schema(
    {
        ownerId: { type: String, required: true },
        partnerIds: {
            type: [String],
            validate: {
                validator: (ids) => ids.length >= 1 && ids.length <= MAX_PARTNERS,
                message: `A wedding plan has 1 to ${MAX_PARTNERS} people.`,
            },
        },
        weddingDate: { type: Date, required: [true, 'Please pick a wedding date.'] },
        shareCode: { type: String, required: true, unique: true },
    },
    { timestamps: true, versionKey: false },
);

weddingSchema.index({ partnerIds: 1 });

weddingSchema.set('toJSON', {
    transform: (doc, ret) => ({
        id: String(ret._id),
        ownerId: ret.ownerId,
        partnerIds: ret.partnerIds,
        weddingDate: ret.weddingDate,
        shareCode: ret.shareCode,
        createdAt: ret.createdAt,
    }),
});

weddingSchema.methods.hasPartner = function hasPartner(uid) {
    return this.partnerIds.includes(uid);
};

const Wedding = mongoose.models.Wedding || mongoose.model('Wedding', weddingSchema);

module.exports = Wedding;
module.exports.MAX_PARTNERS = MAX_PARTNERS;
