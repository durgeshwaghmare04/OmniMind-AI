import "./ChatWindow.css";
import Chat from "./Chat.jsx";
import { MyContext } from "./MyContext.jsx";
import { useContext, useState, useEffect } from "react";
import { ScaleLoader } from "react-spinners";
import { apiFetch } from "./api.js";

function ChatWindow() {
    const {
        prompt,
        setPrompt,
        reply,
        setReply,
        currThreadId,
        prevChats,
        setPrevChats,
        setNewChat
    } = useContext(MyContext);

    const [loading, setLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [analysis, setAnalysis] = useState(null);

    const getReply = async () => {
        if (!prompt.trim() || loading) return;

        const currentPrompt = prompt;

        setLoading(true);
        setNewChat(false);
        setAnalysis(null);

        try {
         const response = await apiFetch(
                    "/api/chat",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: currentPrompt,
                        threadId: currThreadId
                    })
                }
            );

            const res = await response.json();

            if (!response.ok) {
                throw new Error(res.error || "Chat request failed");
            }

            setAnalysis(res.analysis || null);
            setReply(res.reply);
        } catch (err) {
            console.log(err);
            setReply("Sorry, the request could not be completed.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (prompt && reply) {
            setPrevChats(prevChats => [
                ...prevChats,
                {
                    role: "user",
                    content: prompt
                },
                {
                    role: "assistant",
                    content: reply
                }
            ]);
        }

        setPrompt("");
    }, [reply]);

    const handleProfileClick = () => {
        setIsOpen(!isOpen);
    };

    return (
        <div className="chatWindow">
            <div className="navbar">
                <span>
                    OmniMind AI <i className="fa-solid fa-chevron-down"></i>
                </span>

                <div
                    className="userIconDiv"
                    onClick={handleProfileClick}
                >
                    <span className="userIcon">
                        <i className="fa-solid fa-user"></i>
                    </span>
                </div>
            </div>

            {isOpen && (
                <div className="dropDown">
                    <div className="dropDownItem">
                        <i className="fa-regular fa-circle-user"></i>
                        Profile
                    </div>

                    <div className="dropDownItem">
                        <i className="fa-solid fa-gear"></i>
                        Settings
                    </div>

                    <div className="dropDownItem">
                        <i className="fa-solid fa-arrow-right-from-bracket"></i>
                        Logout
                    </div>
                </div>
            )}

            <Chat analysis={analysis} />

            <ScaleLoader color="#fff" loading={loading} />

            <div className="chatInput">
                <div className="inputBox">
                    <input
                        placeholder="Start a conversation with OmniMind…"
                        value={prompt}
                        onChange={e => setPrompt(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === "Enter") getReply();
                        }}
                    />

                    <div id="submit" onClick={getReply}>
                        <i className="fa-solid fa-arrow-up-from-bracket"></i>
                    </div>
                </div>

                <p className="info">
                    OmniMind AI can provide different perspectives.
                    Verify important information when it matters 🤚.
                </p>
            </div>
        </div>
    );
}

export default ChatWindow;

// import "./ChatWindow.css";
// import Chat from "./Chat.jsx";
// import { MyContext } from "./MyContext.jsx";
// import { useContext, useState, useEffect } from "react";
// import { ScaleLoader } from "react-spinners";

// function ChatWindow() {
//     const {prompt, setPrompt, reply, setReply, currThreadId, prevChats, setPrevChats, setNewChat} = useContext(MyContext);
//     const [loading, setLoading] = useState(false);
//     const [isOpen, setIsOpen] = useState(false);

//     const getReply = async () => {
//         setLoading(true);
//         setNewChat(false);

//         console.log("message", prompt, "threadId", currThreadId);
//         const options = {
//             method: "POST",
//             headers: {
//                 "Content-Type":"application/json"
//             },
//             body: JSON.stringify({
//                 message: prompt,
//                 threadId: currThreadId
//             })
//         };

//         try { 
//             const response = await fetch("http://localhost:8080/api/chat", options);
//             const res = await response.json();
//             console.log(res);
//             setReply(res.reply);
//         } catch(err) {
//             console.log(err);
//         }
//         setLoading(false);
//     }

//     //Append new chat to prevChats
//     useEffect(() => {
//         if(prompt && reply) {
//             setPrevChats(prevChats => (
//                 [...prevChats, {
//                     role: "user",
//                     content: prompt
//                 },{
//                     role: "assistant",
//                     content: reply
//                 }]
//             ))
//         }

//         setPrompt("");
//     }, [reply]);


//     const handleProfileClick = () => {
//         setIsOpen(!isOpen);
//     }

//     return(
//         <div className="chatWindow">
//             <div className="navbar">
//                 <span>OmniMind AI <i className="fa-solid fa-chevron-down"></i></span>
//                 <div className="userIconDiv" onClick={handleProfileClick}>
//                 <span className="userIcon"><i className="fa-solid fa-user"></i></span>   
//                 </div>
//             </div>
//             {
//                 isOpen &&
//                 <div className="dropDown">
//                     <div className="dropDownItem"><i class="fa-regular fa-circle-user"></i>Profile</div>
//                     <div className="dropDownItem"><i class="fa-solid fa-gear"></i>Settings</div>
//                     <div className="dropDownItem"><i class="fa-solid fa-arrow-right-from-bracket"></i>Logout</div>
//                 </div>
//             }
//             <Chat></Chat>

//             <ScaleLoader color="#fff" loading={loading}>
//             </ScaleLoader>
//             <div className="chatInput">
//                 <div className="inputBox">
//                     <input placeholder="Start a conversation with OmniMind…"
//                         value={prompt}
//                         onChange={(e) => setPrompt(e.target.value)}
//                         onKeyDown={(e) => e.key === 'Enter'? getReply() : ''}
//                         >

//                     </input>
//                     <div id="submit" onClick={getReply}><i className="fa-solid fa-arrow-up-from-bracket"></i></div>
//                 </div>
//                 <p className="info">
//                     OmniMind AI can provide different perspectives. Verify important information when it matters &#x1F592;.
//                 </p>
//             </div>
//         </div>
//     )
// }

// export default ChatWindow;