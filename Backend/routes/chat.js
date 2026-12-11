
import express from "express";
import multer from "multer";
import { createHash } from "node:crypto";
import Thread from "../models/Thread.js";
import getOPENROUTERAPIResponse from "../utils/openrouterai.js";

import {
    parseFile,
    isAllowedFile,
    MAX_FILE_SIZE,
    MAX_FILES
} from "../utils/fileParser.js";

const router = express.Router();

// Validate anonymous session token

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

// File upload configuration

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: MAX_FILES,
        fields: 2,
        fieldSize: 16000,
        parts: MAX_FILES + 3
    },

    fileFilter: (req, file, callback) => {
        if (!isAllowedFile(file.originalname)) {
            return callback(
                new Error("Unsupported file type.")
            );
        }

        callback(null, true);
    }
});

// Server resource limits

let activeRequests = 0;

const MAX_ACTIVE_REQUESTS = 1;
const MAX_THREAD_MESSAGES = 200;
const MAX_THREAD_BYTES = 8 * 1024 * 1024;

const activeThreads = new Set();

// Limit simultaneous chat requests

function limitConcurrentRequests(req, res, next) {
    if (activeRequests >= MAX_ACTIVE_REQUESTS) {
        return res.status(503).json({
            error: "Server is busy. Please try again shortly."
        });
    }

    activeRequests++;

    let released = false;

    const release = () => {
        if (!released) {
            released = true;
            activeRequests--;
        }
    };

    req.releaseChatSlot = release;
    req.chatProcessing = false;

    const uploadTimer = setTimeout(() => {
        if (!req.chatProcessing) {
            req.destroy();
        }
    }, 30000);

    req.startChatProcessing = () => {
        clearTimeout(uploadTimer);
        req.chatProcessing = true;
    };

    const releaseBeforeProcessing = () => {
        clearTimeout(uploadTimer);

        if (!req.chatProcessing) {
            release();
        }
    };

    res.once("finish", releaseBeforeProcessing);
    res.once("close", releaseBeforeProcessing);

    next();
}

// Handle file upload errors

function handleUpload(req, res, next) {
    upload.array("files", MAX_FILES)(
        req,
        res,
        err => {
            if (res.destroyed || req.aborted) {
                req.releaseChatSlot();
                return;
            }

            if (err instanceof multer.MulterError) {
                if (err.code === "LIMIT_FILE_SIZE") {
                    return res.status(413).json({
                        error: "Each file must be smaller than 5 MB."
                    });
                }

                return res.status(400).json({
                    error: "Invalid upload. Maximum 3 files allowed."
                });
            }

            if (err) {
                return res.status(400).json({
                    error: "Unsupported or invalid file."
                });
            }

            next();
        }
    );
}

// Send message with optional attachments

router.post(
    "/chat",
    limitConcurrentRequests,
    handleUpload,

    async (req, res) => {
        if (res.destroyed || req.aborted) {
            req.releaseChatSlot();
            return;
        }

        req.startChatProcessing();

        try {
            const { threadId, message = "" } = req.body || {};
            const ownerId = req.ownerId;
            const files = req.files || [];

            if (
                typeof threadId !== "string" ||
                !threadId.trim() ||
                threadId.length > 100 ||
                typeof message !== "string" ||
                message.length > 4000 ||
                (!message.trim() && files.length === 0)
            ) {
                return res.status(400).json({
                    error: "Invalid message or thread ID."
                });
            }

            const requestKey = `${ownerId}:${threadId}`;

            if (activeThreads.has(requestKey)) {
                return res.status(409).json({
                    error: "A message is already being processed."
                });
            }

            activeThreads.add(requestKey);

            try {
                let thread = await Thread.findOne({
                    threadId,
                    ownerId
                });

                // Prevent thread ID collisions

                if (!thread) {
                    const existingThread = await Thread.exists({
                        threadId
                    });

                    if (existingThread) {
                        return res.status(409).json({
                            error: "Unable to use this thread ID."
                        });
                    }
                }

                // Limit conversation storage

                if (
                    thread &&
                    (
                        thread.messages.length + 2 >
                            MAX_THREAD_MESSAGES ||
                        Buffer.byteLength(
                            JSON.stringify(thread.toObject()),
                            "utf8"
                        ) >= MAX_THREAD_BYTES
                    )
                ) {
                    return res.status(409).json({
                        error: "Chat limit reached. Please start a new chat."
                    });
                }

                const attachments = [];

                // Process attachments sequentially

                for (const file of files) {
                    if (res.destroyed || req.aborted) {
                        return;
                    }

                    try {
                        const parsed = await parseFile(file);
                        attachments.push(parsed);

                    } catch {
                        return res.status(400).json({
                            error:
                                "Unable to read attachment: " +
                                file.originalname.slice(0, 200)
                        });
                    }
                }

                const currentMessage =
                    message.trim() ||
                    "Analyze the attached files.";

                // Create new conversation

                if (!thread) {
                    thread = new Thread({
                        ownerId,
                        threadId,
                        title: currentMessage.slice(0, 100),
                        messages: []
                    });
                }

                // Keep conversation context bounded

                const history = thread.messages.slice(-6);

                if (res.destroyed || req.aborted) {
                    return;
                }

                const result = await getOPENROUTERAPIResponse(
                    currentMessage,
                    history,
                    attachments
                );

                // Check AI response

                const hasSuccessfulResponse =
                    result.analysis?.models?.some(
                        model => model.status === "success"
                    );

                if (
                    !hasSuccessfulResponse ||
                    typeof result.reply !== "string" ||
                    !result.reply.trim()
                ) {
                    return res.status(503).json({
                        error: result.reply ||
                            "AI models are currently unavailable.",
                        analysis: result.analysis
                    });
                }

                // Store metadata and extracted text only

                const savedAttachments = attachments.map(file => ({
                    name: file.name,
                    type: file.type,
                    size: file.size,
                    kind: file.kind,
                    text: file.kind === "text"
                        ? file.text
                        : "",
                    truncated: file.truncated || false
                }));

                thread.messages.push({
                    role: "user",
                    content: currentMessage,
                    attachments: savedAttachments
                });

                thread.messages.push({
                    role: "assistant",
                    content: result.reply
                });

                thread.updatedAt = new Date();

                // Final conversation size validation

                if (
                    Buffer.byteLength(
                        JSON.stringify(thread.toObject()),
                        "utf8"
                    ) > MAX_THREAD_BYTES
                ) {
                    return res.status(409).json({
                        error: "Chat size limit reached. Please start a new chat."
                    });
                }

                await thread.save();

                return res.json({
                    reply: result.reply,
                    analysis: result.analysis,

                    attachments: savedAttachments.map(file => ({
                        name: file.name,
                        type: file.type,
                        size: file.size,
                        kind: file.kind,
                        truncated: file.truncated
                    }))
                });

            } catch (err) {
                console.error(
                    "Chat processing failed:",
                    err.name
                );

                if (err.code === 11000) {
                    return res.status(409).json({
                        error: "Thread conflict. Please try again."
                    });
                }

                return res.status(500).json({
                    error: "Unable to process chat."
                });

            } finally {
                activeThreads.delete(requestKey);
            }

        } finally {
            req.releaseChatSlot();
        }
    }
);

// Get current user's chat history

router.get("/thread", async (req, res) => {
    try {
        const threads = await Thread.find({
            ownerId: req.ownerId
        })
            .select("threadId title updatedAt")
            .sort({ updatedAt: -1 });

        return res.json(threads);

    } catch {
        return res.status(500).json({
            error: "Failed to fetch threads."
        });
    }
});

// Get current user's conversation

router.get("/thread/:threadId", async (req, res) => {
    try {
        const thread = await Thread.findOne({
            threadId: req.params.threadId,
            ownerId: req.ownerId
        }).lean();

        if (!thread) {
            return res.status(404).json({
                error: "Thread not found."
            });
        }

        // Return attachment metadata only

        const messages = thread.messages.map(message => ({
            role: message.role,
            content: message.content,
            timestamp: message.timestamp,

            attachments: (message.attachments || []).map(file => ({
                name: file.name,
                type: file.type,
                size: file.size,
                kind: file.kind,
                truncated: file.truncated
            }))
        }));

        return res.json(messages);

    } catch {
        return res.status(500).json({
            error: "Failed to fetch chat."
        });
    }
});

// Delete current user's conversation

router.delete("/thread/:threadId", async (req, res) => {
    try {
        const requestKey =
            `${req.ownerId}:${req.params.threadId}`;

        if (activeThreads.has(requestKey)) {
            return res.status(409).json({
                error: "Please wait until the response is complete."
            });
        }

        const deletedThread = await Thread.findOneAndDelete({
            threadId: req.params.threadId,
            ownerId: req.ownerId
        });

        if (!deletedThread) {
            return res.status(404).json({
                error: "Thread not found."
            });
        }

        return res.json({
            success: "Thread deleted successfully"
        });

    } catch {
        return res.status(500).json({
            error: "Failed to delete thread."
        });
    }
});

export default router;

