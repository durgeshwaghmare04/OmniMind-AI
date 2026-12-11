
import express from "express";
import "dotenv/config";
import cors from "cors";
import mongoose from "mongoose";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import chatRoutes from "./routes/chat.js";

const app = express();
const PORT = process.env.PORT || 8080;

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

app.use(helmet());

const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Origin not allowed"));
        }
    }
}));

app.use(express.json({ limit: "32kb" }));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    message: {
        error: "Too many requests. Please try again later."
    }
});

const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: {
        error: "Chat limit reached. Please try again later."
    }
});

app.get("/", (req, res) => {
    res.json({
        status: "success",
        message: "OmniMind AI Backend is running"
    });
});

app.use("/api", apiLimiter);
app.post("/api/chat", chatLimiter);
app.use("/api", chatRoutes);

const startServer = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        console.log("Connected with Database!");

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server running on ${PORT}`);
        });

    } catch (err) {
        console.error("Database connection failed:", err.message);
        process.exit(1);
    }
};

startServer();
