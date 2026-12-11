
import mongoose from "mongoose";

const AttachmentSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        maxlength: 200
    },
    type: {
        type: String,
        required: true
    },
    size: {
        type: Number,
        required: true,
        min: 0,
        max: 5 * 1024 * 1024
    },
    kind: {
        type: String,
        enum: ["text", "image"],
        required: true
    },
    text: {
        type: String,
        maxlength: 15000,
        default: ""
    },
    truncated: {
        type: Boolean,
        default: false
    }
}, {
    _id: false
});

const MessageSchema = new mongoose.Schema({
    role: {
        type: String,
        enum: ["user", "assistant"],
        required: true
    },
    content: {
        type: String,
        required: true
    },
    attachments: {
        type: [AttachmentSchema],
        default: [],
        validate: {
            validator: files => files.length <= 3,
            message: "Maximum 3 attachments allowed."
        }
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
});

const ThreadSchema = new mongoose.Schema({
    ownerId: {
        type: String,
        required: true,
        index: true
    },
    threadId: {
        type: String,
        required: true,
        unique: true
    },
    title: {
        type: String,
        default: "New Chat"
    },
    messages: [MessageSchema],
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

ThreadSchema.index({
    ownerId: 1,
    updatedAt: -1
});

export default mongoose.model("Thread", ThreadSchema);
