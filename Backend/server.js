
import express from "express";
import "dotenv/config";
import cors from "cors";
import mongoose from "mongoose";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import chatRoutes from "./routes/chat.js";

const app = express();
const PORT = process.env.PORT || 8080;

app.disable("x-powered-by");

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

app.use(helmet());

// Allowed frontend origins
const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL
]
.filter(Boolean)
.map(origin => origin.replace(/\/+$/, ""));

// CORS configuration
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        const error = new Error("Origin not allowed");
        error.status = 403;

        callback(error);
    },

    methods: ["GET", "POST", "DELETE", "OPTIONS"],

    allowedHeaders: [
        "Content-Type",
        "X-Session-Token"
    ],

    maxAge: 600
}));

// JSON requests only.
// Multipart uploads are handled by Multer.
app.use(express.json({
    limit: "32kb"
}));

// General API rate limit
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-7",
    legacyHeaders: false,

    message: {
        error: "Too many requests. Please try again later."
    }
});

// Chat and upload rate limit
const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,

    message: {
        error: "Chat limit reached. Please try again later."
    }
});

// Backend health check
app.get("/", (req, res) => {
    res.json({
        status: "success",
        message: "OmniMind AI Backend is running",
        database:
            mongoose.connection.readyState === 1
                ? "connected"
                : "disconnected"
    });
});

// Prevent caching of private conversations
app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

// API routes
app.use("/api", apiLimiter);
app.post("/api/chat", chatLimiter);
app.use("/api", chatRoutes);

// Unknown route handling
app.use((req, res) => {
    res.status(404).json({
        error: "Route not found."
    });
});

// Global error handling
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err.type === "entity.too.large") {
        return res.status(413).json({
            error: "Request size is too large."
        });
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "Invalid JSON request."
        });
    }

    if (err.status === 403) {
        return res.status(403).json({
            error: "Origin not allowed."
        });
    }

    console.error("Server error:", err.name);

    return res.status(500).json({
        error: "Internal server error."
    });
});

// Start server
const startServer = async () => {
    try {
        const requiredVariables = [
            "MONGODB_URI",
            "OPENROUTER_API_KEY"
        ];

        for (const variable of requiredVariables) {
            if (!process.env[variable]) {
                throw new Error(
                    `Missing environment variable: ${variable}`
                );
            }
        }

        await mongoose.connect(
            process.env.MONGODB_URI,
            {
                serverSelectionTimeoutMS: 10000
            }
        );

        console.log("Connected with Database!");

        app.listen(PORT, "0.0.0.0", () => {
            console.log("==============================");
            console.log("OMNIMIND AI BACKEND STARTED");
            console.log(`Server running on port ${PORT}`);
            console.log("==============================");
        });

    } catch (err) {
        console.error("Startup failed:", err.message);
        process.exit(1);
    }
};

startServer();
