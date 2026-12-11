
import { parentPort, workerData } from "node:worker_threads";
import yauzl from "yauzl";

const MAX_TEXT_LENGTH = 15000;
const MAX_UNCOMPRESSED_SIZE = 20 * 1024 * 1024;
const MAX_ENTRY_SIZE = 8 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 500;
const MAX_PDF_PAGES = 50;

// Validate DOCX archive before extraction

function validateDocx(buffer) {
    return new Promise((resolve, reject) => {
        yauzl.fromBuffer(
            buffer,
            {
                lazyEntries: true,
                validateEntrySizes: true,
                strictFileNames: true
            },
            (error, zip) => {
                if (error) {
                    reject(new Error("Invalid DOCX file."));
                    return;
                }

                let totalSize = 0;
                let entryCount = 0;
                let hasDocument = false;
                let settled = false;

                const fail = message => {
                    if (settled) return;

                    settled = true;
                    zip.close();
                    reject(new Error(message));
                };

                zip.on("error", () => {
                    fail("Invalid DOCX archive.");
                });

                zip.on("entry", entry => {
                    entryCount++;
                    totalSize += entry.uncompressedSize;

                    if (
                        entryCount > MAX_ZIP_ENTRIES ||
                        totalSize > MAX_UNCOMPRESSED_SIZE ||
                        entry.uncompressedSize > MAX_ENTRY_SIZE
                    ) {
                        fail("DOCX extraction limit exceeded.");
                        return;
                    }

                    if (entry.generalPurposeBitFlag & 1) {
                        fail("Encrypted DOCX files are not supported.");
                        return;
                    }

                    if (entry.fileName === "word/document.xml") {
                        hasDocument = true;
                    }

                    if (entry.fileName.endsWith("/")) {
                        zip.readEntry();
                        return;
                    }

                    zip.openReadStream(entry, (err, stream) => {
                        if (err) {
                            fail("Unable to validate DOCX entry.");
                            return;
                        }

                        let actualSize = 0;

                        stream.on("data", chunk => {
                            actualSize += chunk.length;

                            if (
                                actualSize > MAX_ENTRY_SIZE ||
                                actualSize > entry.uncompressedSize
                            ) {
                                stream.destroy();
                                fail("DOCX extraction limit exceeded.");
                            }
                        });

                        stream.on("error", () => {
                            fail("Invalid compressed DOCX entry.");
                        });

                        stream.on("end", () => {
                            if (!settled) zip.readEntry();
                        });
                    });
                });

                zip.on("end", () => {
                    if (settled) return;

                    settled = true;

                    if (!hasDocument) {
                        reject(new Error("Invalid Word document."));
                        return;
                    }

                    resolve();
                });

                zip.readEntry();
            }
        );
    });
}

// Extract document text

async function extractDocument() {
    const buffer = Buffer.from(workerData.buffer);
    const extension = workerData.extension;

    let text = "";

    if (extension === ".pdf") {
        if (!buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
            throw new Error("Invalid PDF format.");
        }

        const { PDFParse } = await import("pdf-parse");

        const parser = new PDFParse({
            data: new Uint8Array(buffer)
        });

        try {
            const info = await parser.getInfo();

            if (info.total > MAX_PDF_PAGES) {
                throw new Error(
                    "PDF must contain 50 pages or fewer."
                );
            }

            const result = await parser.getText();
            text = result.text || "";

        } finally {
            await parser.destroy();
        }

    } else if (extension === ".docx") {
        await validateDocx(buffer);

        const { default: mammoth } = await import("mammoth");

        const result = await mammoth.extractRawText({
            buffer
        });

        text = result.value || "";

    } else {
        throw new Error("Unsupported document format.");
    }

    text = text.trim();

    if (!text) {
        throw new Error("No readable text found in the document.");
    }

    return {
        text: text.slice(0, MAX_TEXT_LENGTH),
        truncated: text.length > MAX_TEXT_LENGTH
    };
}

try {
    const result = await extractDocument();

    parentPort.postMessage({
        success: true,
        ...result
    });

} catch (error) {
    parentPort.postMessage({
        success: false,
        error: error.message || "Document processing failed."
    });
}
