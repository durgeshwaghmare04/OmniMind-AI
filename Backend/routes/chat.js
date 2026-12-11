import express from "express";
import Thread from "../models/Thread.js";
import getOPENROUTERAPIResponse from "../utils/openrouterai.js";

const router = express.Router();

// Send a message and receive OmniMind's answer plus analysis.
router.post("/chat", async (req, res) => {
    const { threadId, message } = req.body;

    if (
        !threadId ||
        typeof message !== "string" ||
        !message.trim()
    ) {
        return res.status(400).json({
            error: "threadId and message are required"
        });
    }

    try {
        let thread = await Thread.findOne({ threadId });

        if (!thread) {
            thread = new Thread({
                threadId,
                title: message.trim(),
                messages: [
                    {
                        role: "user",
                        content: message.trim()
                    }
                ]
            });
        } else {
            thread.messages.push({
                role: "user",
                content: message.trim()
            });
        }

        const result = await getOPENROUTERAPIResponse(message.trim());

        // Save only the assistant's text reply in the conversation.
        thread.messages.push({
            role: "assistant",
            content: result.reply
        });

        thread.updatedAt = new Date();

        await thread.save();

        // Send reply and analysis separately to the frontend.
        return res.json({
            reply: result.reply,
            analysis: result.analysis
        });
    } catch (err) {
        console.log(err);

        return res.status(500).json({
            error: "Something went wrong while processing the chat."
        });
    }
});

// Get all threads, newest first.
router.get("/thread", async (req, res) => {
    try {
        const threads = await Thread.find({}).sort({ updatedAt: -1 });
        return res.json(threads);
    } catch (err) {
        console.log(err);

        return res.status(500).json({
            error: "Failed to fetch threads"
        });
    }
});

// Get messages from one thread.
router.get("/thread/:threadId", async (req, res) => {
    const { threadId } = req.params;

    try {
        const thread = await Thread.findOne({ threadId });

        if (!thread) {
            return res.status(404).json({
                error: "Thread not found"
            });
        }

        return res.json(thread.messages);
    } catch (err) {
        console.log(err);

        return res.status(500).json({
            error: "Failed to fetch chat"
        });
    }
});

// Delete a thread.
router.delete("/thread/:threadId", async (req, res) => {
    const { threadId } = req.params;

    try {
        const deletedThread = await Thread.findOneAndDelete({ threadId });

        if (!deletedThread) {
            return res.status(404).json({
                error: "Thread not found"
            });
        }

        return res.status(200).json({
            success: "Thread deleted successfully"
        });
    } catch (err) {
        console.log(err);

        return res.status(500).json({
            error: "Failed to delete thread"
        });
    }
});

export default router;