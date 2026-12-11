
import "./ChatWindow.css";
import Chat from "./Chat";
import { MyContext } from "./MyContext";
import { useContext, useState, useRef, useEffect } from "react";
import { ScaleLoader } from "react-spinners";
import { apiFetch } from "./api";

const MAX_FILES = 3;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
    ".pdf", ".docx", ".txt", ".csv", ".json",
    ".md", ".java", ".py", ".js", ".jsx",
    ".ts", ".tsx", ".html", ".css", ".cpp",
    ".c", ".sql", ".xml", ".log", ".yaml",
    ".yml", ".jpg", ".jpeg", ".png", ".webp"
];

function ChatWindow() {
    const {
        prompt,
        setPrompt,
        setReply,
        currThreadId,
        setPrevChats,
        setNewChat,
        setAllThreads
    } = useContext(MyContext);

    const [loading, setLoading] = useState(false);
    const [analysis, setAnalysis] = useState(null);
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    const fileInputRef = useRef(null);
    const activeThreadRef = useRef(currThreadId);
    const requestRef = useRef(false);

    useEffect(() => {
        activeThreadRef.current = currThreadId;
        setFiles([]);
        setAnalysis(null);
        setError("");
    }, [currThreadId]);

    const handleFiles = (event) => {
        const selectedFiles = Array.from(
            event.target.files || []
        );

        event.target.value = "";
        setError("");

        const validFiles = [...files];

        for (const file of selectedFiles) {
            const extension = "." +
                file.name.split(".").pop().toLowerCase();

            if (!ALLOWED_EXTENSIONS.includes(extension)) {
                setError(`Unsupported file: ${file.name}`);
                continue;
            }

            if (file.size > MAX_FILE_SIZE) {
                setError(`${file.name} exceeds 5 MB.`);
                continue;
            }

            if (file.size === 0) {
                setError(`${file.name} is empty.`);
                continue;
            }

            if (validFiles.length >= MAX_FILES) {
                setError("Maximum 3 files allowed.");
                break;
            }

            const duplicate = validFiles.some(
                item =>
                    item.name === file.name &&
                    item.size === file.size &&
                    item.lastModified === file.lastModified
            );

            if (!duplicate) {
                validFiles.push(file);
            }
        }

        setFiles(validFiles);
    };

    const removeFile = (index) => {
        setFiles(previous =>
            previous.filter((_, i) => i !== index)
        );

        setError("");
    };

    const refreshThreads = async () => {
        try {
            const response = await apiFetch("/api/thread");

            if (!response.ok) return;

            const data = await response.json();

            if (Array.isArray(data)) {
                setAllThreads(data);
            }
        } catch {
            console.warn("Unable to refresh chat history.");
        }
    };

    const getReply = async () => {
        const currentPrompt = prompt.trim();

        if (
            requestRef.current ||
            (!currentPrompt && files.length === 0)
        ) return;

        requestRef.current = true;

        const requestThreadId = currThreadId;
        const selectedFiles = [...files];

        const userMessage =
            currentPrompt || "Analyze the attached files.";

        setLoading(true);
        setError("");
        setAnalysis(null);

        try {
            let options;

            if (selectedFiles.length > 0) {
                const formData = new FormData();

                formData.append("message", currentPrompt);
                formData.append("threadId", requestThreadId);

                selectedFiles.forEach(file => {
                    formData.append("files", file);
                });

                options = {
                    method: "POST",
                    body: formData
                };

            } else {
                options = {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: currentPrompt,
                        threadId: requestThreadId
                    })
                };
            }

            const response = await apiFetch(
                "/api/chat",
                options
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to process request."
                );
            }

            if (typeof data.reply !== "string") {
                throw new Error("Invalid AI response.");
            }

            if (activeThreadRef.current === requestThreadId) {
                setNewChat(false);

                setPrevChats(previous => [
                    ...previous,
                    {
                        role: "user",
                        content: userMessage,
                        attachments: data.attachments || []
                    },
                    {
                        role: "assistant",
                        content: data.reply
                    }
                ]);

                setReply(data.reply);
                setAnalysis(data.analysis || null);
                setPrompt("");
                setFiles([]);
            }

            await refreshThreads();

        } catch (err) {
            if (activeThreadRef.current === requestThreadId) {
                setError(
                    err.message || "Something went wrong."
                );
            }

        } finally {
            requestRef.current = false;
            setLoading(false);
        }
    };

    const handleKeyDown = (event) => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
        ) {
            event.preventDefault();
            getReply();
        }
    };

    const formatSize = (bytes) => {
        return bytes >= 1024 * 1024
            ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(bytes / 1024))} KB`;
    };

    return (
        <div className="chatWindow">

            <div className="navbar">
                <span>
                    OmniMind AI
                    <i className="fa-solid fa-angle-down"></i>
                </span>

                <button
                    type="button"
                    className="profileButton"
                    aria-label="Session information"
                    onClick={() => setIsOpen(!isOpen)}
                >
                    <i className="fa-solid fa-user"></i>
                </button>
            </div>

            {isOpen && (
                <div className="dropDown">
                    <strong>Guest Session</strong>
                    <p>
                        Your chats are linked to this browser.
                    </p>
                </div>
            )}

            <Chat analysis={analysis} />

            <div className="loadingArea">
                <ScaleLoader
                    color="#339cff"
                    loading={loading}
                />

                {loading && (
                    <p>OmniMind AI is thinking...</p>
                )}
            </div>

            <div className="chatInput">

                {error && (
                    <div className="chatError" role="alert">
                        {error}

                        <button
                            type="button"
                            aria-label="Dismiss error"
                            onClick={() => setError("")}
                        >
                            <i className="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                )}

                {files.length > 0 && (
                    <div className="attachmentList">

                        {files.map((file, index) => (
                            <div
                                className="attachmentCard"
                                key={`${file.name}-${index}`}
                            >
                                <i className={
                                    file.type.startsWith("image/")
                                        ? "fa-solid fa-image"
                                        : "fa-solid fa-file-lines"
                                }></i>

                                <div className="attachmentDetails">
                                    <span title={file.name}>
                                        {file.name}
                                    </span>

                                    <small>
                                        {formatSize(file.size)}
                                    </small>
                                </div>

                                <button
                                    type="button"
                                    disabled={loading}
                                    aria-label={`Remove ${file.name}`}
                                    onClick={() => removeFile(index)}
                                >
                                    <i className="fa-solid fa-xmark"></i>
                                </button>
                            </div>
                        ))}

                    </div>
                )}

                <div className="inputBox">

                    <input
                        type="file"
                        ref={fileInputRef}
                        accept={ALLOWED_EXTENSIONS.join(",")}
                        multiple
                        hidden
                        onChange={handleFiles}
                    />

                    <button
                        type="button"
                        className="attachButton"
                        title="Attach files (max 3, 5 MB each)"
                        aria-label="Attach files"
                        disabled={loading || files.length >= MAX_FILES}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <i className="fa-solid fa-paperclip"></i>
                    </button>

                    <textarea
                        placeholder="Ask OmniMind AI anything..."
                        value={prompt}
                        maxLength={4000}
                        rows={1}
                        disabled={loading}
                        onChange={event => setPrompt(event.target.value)}
                        onKeyDown={handleKeyDown}
                    />

                    <button
                        type="button"
                        id="submit"
                        aria-label="Send message"
                        disabled={
                            loading ||
                            (!prompt.trim() && files.length === 0)
                        }
                        onClick={getReply}
                    >
                        <i className="fa-solid fa-arrow-up"></i>
                    </button>

                </div>

                <p className="info">
                    OmniMind AI can make mistakes.
                    Verify important information.
                </p>

                <p className="uploadPrivacy">
                    Files may be processed by third-party AI providers.
                    Extracted document text is saved with chat history.
                    Avoid uploading sensitive information.
                </p>

            </div>

        </div>
    );
}

export default ChatWindow;
