
import express from "express";
import { createHash } from "node:crypto";
import Thread from "../models/Thread.js";
import getOPENROUTERAPIResponse from "../utils/openrouterai.js";

const router = express.Router();

// Validate anonymous session token.
router.use((req, res, next) => {
    const token = req.get("X-Session-Token");

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        return res.status(401).json({
            error: "Invalid session"
        });
    }

    req.ownerId = createHash("sha256")
        .update(token)
        .digest("hex");

    next();
});

// Send message
router.post("/chat", async (req, res) => {
    const { threadId, message } = req.body;
    const ownerId = req.ownerId;

    if (
        typeof threadId !== "string" ||
        !threadId ||
        threadId.length > 100 ||
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 4000
    ) {
        return res.status(400).json({
            error: "Invalid thread ID or message"
        });
    }

    try {
        let thread = await Thread.findOne({
            threadId,
            ownerId
        });

        if (!thread) {
            thread = new Thread({
                ownerId,
                threadId,
                title: message.trim().slice(0, 100),
                messages: []
            });
        }

        const result = await getOPENROUTERAPIResponse(
            message.trim()
        );

        thread.messages.push({
            role: "user",
            content: message.trim()
        });

        thread.messages.push({
            role: "assistant",
            content: result.reply
        });

        thread.updatedAt = new Date();

        await thread.save();

        return res.json({
            reply: result.reply,
            analysis: result.analysis
        });

    } catch (err) {
        console.error(err.message);

        return res.status(500).json({
            error: "Unable to process chat"
        });
    }
});

// Get only current user's threads
router.get("/thread", async (req, res) => {
    try {
        const threads = await Thread.find({
            ownerId: req.ownerId
        })
        .select("threadId title updatedAt")
        .sort({ updatedAt: -1 });

        return res.json(threads);

    } catch (err) {
        return res.status(500).json({
            error: "Failed to fetch threads"
        });
    }
});

// Get current user's conversation
router.get("/thread/:threadId", async (req, res) => {
    try {
        const thread = await Thread.findOne({
            threadId: req.params.threadId,
            ownerId: req.ownerId
        });

        if (!thread) {
            return res.status(404).json({
                error: "Thread not found"
            });
        }

        return res.json(thread.messages);

    } catch (err) {
        return res.status(500).json({
            error: "Failed to fetch chat"
        });
    }
});

// Delete only current user's conversation
router.delete("/thread/:threadId", async (req, res) => {
    try {
        const deletedThread = await Thread.findOneAndDelete({
            threadId: req.params.threadId,
            ownerId: req.ownerId
        });

        if (!deletedThread) {
            return res.status(404).json({
                error: "Thread not found"
            });
        }

        return res.json({
            success: "Thread deleted successfully"
        });

    } catch (err) {
        return res.status(500).json({
            error: "Failed to delete thread"
        });
    }
});

export default router;
