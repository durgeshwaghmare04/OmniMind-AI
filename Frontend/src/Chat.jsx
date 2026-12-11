import "./Chat.css";
import { useContext, useState, useEffect } from "react";
import { MyContext } from "./MyContext";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";

function Chat({ analysis }) {
    const { newChat, prevChats, reply } = useContext(MyContext);

    const [latestReply, setLatestReply] = useState(null);
    const [analysisOpen, setAnalysisOpen] = useState(false);

    useEffect(() => {
        setAnalysisOpen(false);
    }, [analysis]);

    useEffect(() => {
        if (reply === null) {
            setLatestReply(null);
            return;
        }

        if (!prevChats?.length) return;

        const words = reply.split(" ");
        let index = 0;

        setLatestReply("");

        const interval = setInterval(() => {
            setLatestReply(words.slice(0, index + 1).join(" "));
            index++;

            if (index >= words.length) {
                clearInterval(interval);
            }
        }, 40);

        return () => clearInterval(interval);
    }, [prevChats, reply]);

    const getStatusLabel = status => {
        switch (status) {
            case "success":
                return "Successful";
            case "failed":
                return "Failed";
            case "empty":
                return "Empty response";
            case "skipped":
                return "Skipped";
            case "running":
                return "Running";
            case "not_run":
                return "Not run";
            default:
                return status || "Unknown";
        }
    };

    const statusColor = status => {
        if (status === "success") return "#16803c";
        if (status === "failed" || status === "empty") return "#c0392b";
        if (status === "running") return "#b7791f";
        return "#666";
    };

    const formatTime = milliseconds => {
        if (typeof milliseconds !== "number") return "Not available";
        return `${(milliseconds / 1000).toFixed(2)} s`;
    };

    const synthesis = analysis?.synthesis;

    return (
        <>
            {newChat && <h1>Explore Multiple Minds!⭐</h1>}

            <div className="chats">
                {prevChats?.slice(0, -1).map((chat, index) => (
                    <div
                        className={
                            chat.role === "user"
                                ? "userDiv"
                                : "omnimindDiv"
                        }
                        key={index}
                    >
                        {chat.role === "user" ? (
                            <p className="userMessage">{chat.content}</p>
                        ) : (
                            <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
                                {chat.content}
                            </ReactMarkdown>
                        )}
                    </div>
                ))}

                {prevChats.length > 0 && latestReply !== null && (
                    <div className="omnimindDiv" key="latest-reply">
                        <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
                            {latestReply}
                        </ReactMarkdown>

                        {analysis && (
                            <div className="analysisContainer">
                                <button
                                    className="analysisToggle"
                                    onClick={() =>
                                        setAnalysisOpen(open => !open)
                                    }
                                    aria-expanded={analysisOpen}
                                >
                                    <span>
                                        <i className="fa-solid fa-diagram-project"></i>
                                        {" "}View AI Model Analysis
                                    </span>

                                    <i
                                        className={
                                            analysisOpen
                                                ? "fa-solid fa-chevron-up"
                                                : "fa-solid fa-chevron-down"
                                        }
                                    ></i>
                                </button>

                                {analysisOpen && (
                                    <div className="analysisPanel">
                                        <h3>Model execution summary</h3>

                                        <p>
                                            Configured models:{" "}
                                            <strong>
                                                {analysis.configuredModels?.length ??
                                                    analysis.models?.length ??
                                                    0}
                                            </strong>
                                        </p>

                                        <p>
                                            Successful responses:{" "}
                                            <strong>
                                                {analysis.models?.filter(
                                                    model =>
                                                        model.status === "success"
                                                ).length ?? 0}
                                            </strong>
                                        </p>

                                        <p>
                                            Failed or empty responses:{" "}
                                            <strong>
                                                {analysis.models?.filter(
                                                    model =>
                                                        model.status !== "success"
                                                ).length ?? 0}
                                            </strong>
                                        </p>

                                        <p>
                                            Total processing time:{" "}
                                            <strong>
                                                {formatTime(
                                                    analysis.totalLatencyMs
                                                )}
                                            </strong>
                                        </p>

                                        <h3>Individual model results</h3>

                                        {analysis.models?.map((model, index) => (
                                            <details
                                                className="modelAnalysisItem"
                                                key={`${model.model}-${index}`}
                                            >
                                                <summary>
                                                    <span>{model.model}</span>

                                                    <span
                                                        style={{
                                                            color: statusColor(
                                                                model.status
                                                            ),
                                                            fontWeight: "bold"
                                                        }}
                                                    >
                                                        {getStatusLabel(
                                                            model.status
                                                        )}
                                                    </span>
                                                </summary>

                                                <p>
                                                    Response time:{" "}
                                                    <strong>
                                                        {formatTime(
                                                            model.latencyMs
                                                        )}
                                                    </strong>
                                                </p>

                                                {model.response && (
                                                    <div className="modelResponse">
                                                        <strong>
                                                            Model response
                                                        </strong>

                                                        <ReactMarkdown
                                                            rehypePlugins={[
                                                                rehypeHighlight
                                                            ]}
                                                        >
                                                            {model.response}
                                                        </ReactMarkdown>
                                                    </div>
                                                )}

                                                {model.error && (
                                                    <p className="modelError">
                                                        Error: {model.error}
                                                        {model.errorCode &&
                                                            ` (Code: ${model.errorCode})`}
                                                    </p>
                                                )}
                                            </details>
                                        ))}

                                        <h3>Synthesis details</h3>

                                        <p>
                                            Requested synthesis endpoint:{" "}
                                            <strong>
                                                {synthesis?.requestedModel ||
                                                    "Not available"}
                                            </strong>
                                        </p>

                                        <p>
                                            Actual synthesis model:{" "}
                                            <strong>
                                                {synthesis?.actualModel ||
                                                    "Not returned by provider"}
                                            </strong>
                                        </p>

                                        <p>
                                            Synthesis status:{" "}
                                            <strong
                                                style={{
                                                    color: statusColor(
                                                        synthesis?.status
                                                    )
                                                }}
                                            >
                                                {getStatusLabel(
                                                    synthesis?.status
                                                )}
                                            </strong>
                                        </p>

                                        <p>
                                            Candidate responses used:{" "}
                                            <strong>
                                                {synthesis?.candidateCount ?? 0}
                                            </strong>
                                        </p>

                                        <p>
                                            Synthesis time:{" "}
                                            <strong>
                                                {formatTime(
                                                    synthesis?.latencyMs
                                                )}
                                            </strong>
                                        </p>

                                        <p>
                                            Generation parameters:{" "}
                                            <strong>
                                                temperature ={" "}
                                                {synthesis?.requestParameters
                                                    ?.temperature ??
                                                    "provider default"}
                                                , max_tokens ={" "}
                                                {synthesis?.requestParameters
                                                    ?.max_tokens ??
                                                    "provider default"}
                                            </strong>
                                        </p>

                                        <p>
                                            Fallback used:{" "}
                                            <strong>
                                                {synthesis?.fallbackUsed
                                                    ? "Yes — returned a successful model's response"
                                                    : "No"}
                                            </strong>
                                        </p>

                                        <p>
                                            Synthesis method:{" "}
                                            {synthesis?.method || "Not available"}
                                        </p>

                                        {synthesis?.status === "success" &&
                                            synthesis?.synthesisCriteria?.length > 0 && (
                                                <div className="synthesisCriteria">
                                                    <h3>
                                                        Synthesis criteria
                                                    </h3>

                                                    <p>
                                                        These are the instructions
                                                        given to the synthesis
                                                        model to guide how it
                                                        combines candidate answers:
                                                    </p>

                                                    <ul>
                                                        {synthesis.synthesisCriteria.map(
                                                            (criterion, index) => (
                                                                <li key={index}>
                                                                    {criterion}
                                                                </li>
                                                            )
                                                        )}
                                                    </ul>
                                                </div>
                                            )}

                                        {synthesis?.error && (
                                            <p className="modelError">
                                                Synthesis note:{" "}
                                                {synthesis.error}
                                            </p>
                                        )}

                                        <p className="analysisDisclaimer">
                                            The listed criteria are prompt
                                            instructions, not numerical model
                                            scores or independent fact-checking.
                                            They do not guarantee that the final
                                            answer is factually correct or
                                            objectively better than every
                                            individual response.
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {prevChats.length > 0 && latestReply === null && (
                    <div className="omnimindDiv" key="previous-reply">
                        <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
                            {prevChats[prevChats.length - 1].content}
                        </ReactMarkdown>
                    </div>
                )}
            </div>
        </>
    );
}

export default Chat;

// import "./Chat.css";
// import { useContext, useState, useEffect } from "react";
// import { MyContext } from "./MyContext";
// import ReactMarkdown from "react-markdown";
// import rehypeHighlight from "rehype-highlight";
// import "highlight.js/styles/github-dark.css";

// function Chat() {
//     const {newChat, prevChats, reply} = useContext(MyContext);
//     const [latestReply, setLatestReply] = useState(null);

//     useEffect(() => {
//         if(reply === null) {
//             setLatestReply(null); //prevchat load
//             return;
//         }

//         if(!prevChats?.length) return;

//         const content = reply.split(" "); //individual words

//         let idx = 0;
//         const interval = setInterval(() => {
//             setLatestReply(content.slice(0, idx+1).join(" "));

//             idx++;
//             if(idx >= content.length) clearInterval(interval);
//         }, 40);

//         return() => clearInterval(interval);

//     }, [prevChats, reply])

//     return (
//         <>
//             {newChat && <h1>Explore Multiple Minds!⭐</h1>}
//             <div className="chats">
//                 {
//                     prevChats?.slice(0,-1).map((chat, idx) => 
//                         <div className={chat.role ==="user"?"userDiv" : "omnimindDiv"} key={idx}>
//                             {
//                                 chat.role === "user"? 
//                                 <p className="userMessage">{chat.content}</p> : 
//                                 <ReactMarkdown rehypePlugins={rehypeHighlight}>{chat.content}</ReactMarkdown>
//                             }
//                         </div>
//                     )
//                 }

//                 {
//                     prevChats.length > 0 && latestReply !== null &&
//                     <div className="omnimindDiv" key={"typing"} >
//                         <ReactMarkdown rehypePlugins={rehypeHighlight}>{latestReply}</ReactMarkdown>
//                     </div>
//                 }

//                 {
//                     prevChats.length > 0 && latestReply === null &&
//                     <div className="omnimindDiv" key={"typing"} >
//                         <ReactMarkdown rehypePlugins={rehypeHighlight}>{prevChats[prevChats.length-1].content}</ReactMarkdown>
//                     </div>
//                 }
                 
//             </div>
//         </>
//     )
// }

// export default Chat;