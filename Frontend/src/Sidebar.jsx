
import "./Sidebar.css";
import { useContext, useEffect, useRef, useState } from "react";
import { MyContext } from "./MyContext.jsx";
import { v4 as uuidv4 } from "uuid";
import { apiFetch } from "./api.js";
import logo from "./assets/omnimindai.png";

function Sidebar() {
    const {
        allThreads,
        setAllThreads,
        currThreadId,
        setNewChat,
        setPrompt,
        setReply,
        setCurrThreadId,
        setPrevChats
    } = useContext(MyContext);

    const [error, setError] = useState("");
    const [deletingId, setDeletingId] = useState(null);
    const requestId = useRef(0);
    const activeThread = useRef(currThreadId);

    useEffect(() => {
        activeThread.current = currThreadId;
    }, [currThreadId]);

    // Load chat history

    useEffect(() => {
        const controller = new AbortController();

        const getAllThreads = async () => {
            try {
                const response = await apiFetch("/api/thread", {
                    signal: controller.signal
                });

                if (!response.ok) {
                    throw new Error("Unable to load chat history.");
                }

                const data = await response.json();

                if (!Array.isArray(data)) {
                    throw new Error("Invalid chat history.");
                }

                if (!controller.signal.aborted) {
                    setAllThreads(
                        data.map(thread => ({
                            threadId: thread.threadId,
                            title: thread.title
                        }))
                    );
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err.message);
                }
            }
        };

        getAllThreads();

        return () => controller.abort();
    }, [currThreadId, setAllThreads]);

    // Create new chat

    const createNewChat = () => {
        requestId.current++;

        const newThreadId = uuidv4();

        activeThread.current = newThreadId;

        setError("");
        setNewChat(true);
        setPrompt("");
        setReply(null);
        setPrevChats([]);
        setCurrThreadId(newThreadId);
    };

    // Open previous chat

    const changeThread = async (threadId) => {
        if (threadId === activeThread.current) return;

        const currentRequest = ++requestId.current;

        setError("");

        try {
            const response = await apiFetch(
                `/api/thread/${encodeURIComponent(threadId)}`
            );

            if (!response.ok) {
                throw new Error("Unable to open this chat.");
            }

            const data = await response.json();

            if (!Array.isArray(data)) {
                throw new Error("Invalid chat response.");
            }

            if (currentRequest !== requestId.current) return;

            activeThread.current = threadId;

            setPrompt("");
            setReply(null);
            setPrevChats(data);
            setNewChat(false);
            setCurrThreadId(threadId);

        } catch (err) {
            if (currentRequest === requestId.current) {
                setError(err.message);
            }
        }
    };

    // Delete chat

    const deleteThread = async (threadId) => {
        if (deletingId) return;

        const confirmed = window.confirm(
            "Are you sure you want to delete this chat?"
        );

        if (!confirmed) return;

        setDeletingId(threadId);
        setError("");

        // Invalidate pending chat selection
        requestId.current++;

        try {
            const response = await apiFetch(
                `/api/thread/${encodeURIComponent(threadId)}`,
                { method: "DELETE" }
            );

            if (!response.ok) {
                throw new Error("Unable to delete this chat.");
            }

            requestId.current++;

            setAllThreads(prev =>
                prev.filter(thread => thread.threadId !== threadId)
            );

            if (threadId === activeThread.current) {
                createNewChat();
            }

        } catch (err) {
            setError(err.message);
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <section className="sidebar">

            <button
                type="button"
                className="newChatButton"
                onClick={createNewChat}
                title="New chat"
                aria-label="Create new chat"
            >
                <img
                    src={logo}
                    alt="OmniMind AI logo"
                    className="logo"
                />

                <span>
                    <i className="fa-regular fa-pen-to-square"></i>
                </span>
            </button>

            {error && (
                <div className="sidebarError" role="alert">
                    <span>{error}</span>

                    <button
                        type="button"
                        aria-label="Dismiss error"
                        onClick={() => setError("")}
                    >
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>
            )}

            <ul className="history">

                {allThreads?.length === 0 && (
                    <li className="emptyHistory">
                        No previous chats
                    </li>
                )}

                {allThreads?.map(thread => (
                    <li
                        key={thread.threadId}
                        className={
                            thread.threadId === currThreadId
                                ? "highlighted"
                                : ""
                        }
                    >
                        <button
                            type="button"
                            className="threadButton"
                            title={thread.title}
                            onClick={() =>
                                changeThread(thread.threadId)
                            }
                        >
                            {thread.title || "New chat"}
                        </button>

                        <button
                            type="button"
                            className="deleteThreadButton"
                            title="Delete chat"
                            aria-label={`Delete ${thread.title || "chat"}`}
                            disabled={deletingId !== null}
                            onClick={() =>
                                deleteThread(thread.threadId)
                            }
                        >
                            <i className={
                                deletingId === thread.threadId
                                    ? "fa-solid fa-spinner fa-spin"
                                    : "fa-solid fa-trash"
                            }></i>
                        </button>
                    </li>
                ))}
            </ul>

            <div className="sign">
                <p>OmniMind AI &hearts;</p>
            </div>

        </section>
    );
}

export default Sidebar;
