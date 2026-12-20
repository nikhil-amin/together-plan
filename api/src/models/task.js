const mongoose = require('mongoose');

// "Overdue" isn't stored: the app works it out from the deadline.
const STATUSES = ['pending', 'completed'];

const taskSchema = new mongoose.Schema(
    {
        weddingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wedding', required: true },
        title: {
            type: String,
            required: [true, 'Please give the task a title.'],
            trim: true,
            maxlength: [200, 'Keep the title under 200 characters.'],
        },
        description: { type: String, default: '', trim: true, maxlength: [2000, 'Keep the description under 2,000 characters.'] },
        assignedTo: { type: [String], default: [] },
        deadline: { type: Date, required: [true, 'Please pick a deadline.'] },
        status: { type: String, enum: { values: STATUSES, message: 'Status must be pending or completed.' }, default: 'pending' },
        createdBy: { type: String, required: true },
    },
    { timestamps: { createdAt: 'createdAt', updatedAt: 'lastUpdatedAt' }, versionKey: false },
);

taskSchema.index({ weddingId: 1, deadline: 1 });

taskSchema.set('toJSON', {
    transform: (doc, ret) => ({
        id: String(ret._id),
        weddingId: String(ret.weddingId),
        title: ret.title,
        description: ret.description,
        assignedTo: ret.assignedTo,
        deadline: ret.deadline,
        status: ret.status,
        createdBy: ret.createdBy,
        createdAt: ret.createdAt,
        lastUpdatedAt: ret.lastUpdatedAt,
    }),
});

module.exports = mongoose.models.Task || mongoose.model('Task', taskSchema);
module.exports.STATUSES = STATUSES;
