
import path from "node:path";
import { Worker } from "node:worker_threads";

export const MAX_FILE_SIZE = 5 * 1024 * 1024;
export const MAX_FILES = 3;
export const MAX_TEXT_LENGTH = 15000;

const DOCUMENT_TIMEOUT = 10000;

const TEXT_EXTENSIONS = new Set([
    ".txt", ".csv", ".json", ".md",
    ".java", ".py", ".js", ".jsx",
    ".ts", ".tsx", ".html", ".css",
    ".cpp", ".c", ".sql", ".xml",
    ".log", ".yaml", ".yml"
]);

const IMAGE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
};

// Validate supported file extensions

export function isAllowedFile(filename) {
    if (typeof filename !== "string") return false;

    const ext = path.extname(filename).toLowerCase();

    return (
        TEXT_EXTENSIONS.has(ext) ||
        Object.hasOwn(IMAGE_TYPES, ext) ||
        ext === ".pdf" ||
        ext === ".docx"
    );
}

// Process PDF and DOCX in a separate worker

function processDocument(buffer, extension) {
    return new Promise((resolve, reject) => {
        const worker = new Worker(
            new URL("./documentWorker.js", import.meta.url),
            {
                workerData: {
                    buffer,
                    extension
                },
                resourceLimits: {
                    maxOldGenerationSizeMb: 96,
                    maxYoungGenerationSizeMb: 16,
                    stackSizeMb: 4
                }
            }
        );

        let settled = false;

        const finish = async (error, result) => {
            if (settled) return;

            settled = true;
            clearTimeout(timer);

            try {
                await worker.terminate();
            } catch {
                // Worker may have already exited
            }

            if (error) {
                reject(error);
            } else {
                resolve(result);
            }
        };

        const timer = setTimeout(() => {
            finish(
                new Error(
                    "Document processing timed out. Try a smaller file."
                )
            );
        }, DOCUMENT_TIMEOUT);

        worker.once("message", result => {
            if (
                result?.success &&
                typeof result.text === "string"
            ) {
                finish(null, {
                    text: result.text.slice(0, MAX_TEXT_LENGTH),
                    truncated:
                        Boolean(result.truncated) ||
                        result.text.length > MAX_TEXT_LENGTH
                });
            } else {
                finish(
                    new Error(
                        "Unable to process document. Check its format and size."
                    )
                );
            }
        });

        worker.once("error", () => {
            finish(
                new Error("Document processing failed.")
            );
        });

        worker.once("exit", () => {
            if (!settled) {
                finish(
                    new Error("Document processing stopped unexpectedly.")
                );
            }
        });
    });
}

// Parse uploaded files

export async function parseFile(file) {
    if (
        !file ||
        typeof file.originalname !== "string" ||
        !Buffer.isBuffer(file.buffer)
    ) {
        throw new Error("Invalid uploaded file.");
    }

    const ext = path.extname(
        file.originalname
    ).toLowerCase();

    if (!isAllowedFile(file.originalname)) {
        throw new Error("Unsupported file type.");
    }

    if (
        file.buffer.length === 0 ||
        file.buffer.length > MAX_FILE_SIZE
    ) {
        throw new Error(
            "Invalid file or file size exceeds 5 MB."
        );
    }

    const attachment = {
        name: path.basename(file.originalname).slice(0, 200),
        type: file.mimetype || "application/octet-stream",
        size: file.buffer.length
    };

    // PDF and Word documents

    if (ext === ".pdf" || ext === ".docx") {
        const result = await processDocument(
            file.buffer,
            ext
        );

        return {
            ...attachment,
            type: ext === ".pdf"
                ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            kind: "text",
            text: result.text,
            truncated: result.truncated
        };
    }

    // Image attachments

    if (Object.hasOwn(IMAGE_TYPES, ext)) {
        const mime = IMAGE_TYPES[ext];
        const buffer = file.buffer;

        const validImage =
            (
                mime === "image/jpeg" &&
                buffer[0] === 0xff &&
                buffer[1] === 0xd8 &&
                buffer[2] === 0xff
            ) ||
            (
                mime === "image/png" &&
                buffer.subarray(0, 8).equals(
                    Buffer.from([
                        137, 80, 78, 71,
                        13, 10, 26, 10
                    ])
                )
            ) ||
            (
                mime === "image/webp" &&
                buffer.toString("ascii", 0, 4) === "RIFF" &&
                buffer.toString("ascii", 8, 12) === "WEBP"
            );

        if (!validImage) {
            throw new Error("Invalid image format.");
        }

        return {
            ...attachment,
            type: mime,
            kind: "image",
            imageUrl:
                `data:${mime};base64,${buffer.toString("base64")}`
        };
    }

    // Text, CSV and source code files

    let text;

    try {
        text = new TextDecoder("utf-8", {
            fatal: true
        }).decode(file.buffer);
    } catch {
        throw new Error("Invalid UTF-8 text file.");
    }

    if (text.includes("\0")) {
        throw new Error("Invalid text file.");
    }

    text = text.trim();

    if (!text) {
        throw new Error(
            "No readable text found in the file."
        );
    }

    return {
        ...attachment,
        kind: "text",
        text: text.slice(0, MAX_TEXT_LENGTH),
        truncated: text.length > MAX_TEXT_LENGTH
    };
}
