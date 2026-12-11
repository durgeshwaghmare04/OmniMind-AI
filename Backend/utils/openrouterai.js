import "dotenv/config";

const MODEL_LIST = [
    "liquid/lfm-2.5-2.6b:free",
    "inclusionai/ling-3.0-flash-sante:free",
    "poolside/laguna-xs-2.1:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "google/gemma-4-26b-a4b-it:free"
];

const API_URL = "https://openrouter.ai/api/v1/chat/completions";
const SYNTHESIS_MODEL = "openrouter/free";

const GENERATION_PARAMETERS = {
    temperature: 0.2,
    max_tokens: 1200
};

// These are instructions sent to the synthesis model.
// They are not numerical scores or proof of factual correctness.
const SYNTHESIS_CRITERIA = [
    "Question relevance: Include information that directly answers the user's question.",
    "Cross-model consistency: Prefer points that agree across responses, but remember that agreement does not guarantee factual accuracy.",
    "Useful unique details: Include relevant insights found in only one response when they add value.",
    "Contradiction handling: Do not silently combine conflicting claims. Explain important disagreements or uncertainty.",
    "Completeness: Address the important parts of the user's question.",
    "Clarity and organization: Remove repetition and make the final answer easy to understand.",
    "Avoid unsupported claims: Do not invent facts, sources, or consensus.",
    "Preserve caveats: Keep important limitations and uncertainty from the candidate responses."
];

const callModel = async (model, message) => {
    const startTime = Date.now();

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
            },
            body: JSON.stringify({
                model,
                messages: [
                    {
                        role: "user",
                        content: message
                    }
                ],
                ...GENERATION_PARAMETERS
            })
        });

        const data = await response.json();
        const latencyMs = Date.now() - startTime;

        if (!response.ok) {
            return {
                model,
                status: "failed",
                response: null,
                error: data?.error?.message || `HTTP ${response.status}`,
                errorCode: data?.error?.code || response.status,
                latencyMs
            };
        }

        const answer = data?.choices?.[0]?.message?.content;

        if (typeof answer !== "string" || !answer.trim()) {
            return {
                model,
                status: "empty",
                response: null,
                error: "The model returned an empty response.",
                errorCode: null,
                latencyMs
            };
        }

        return {
            model,
            status: "success",
            response: answer,
            error: null,
            errorCode: null,
            latencyMs
        };
    } catch (err) {
        return {
            model,
            status: "failed",
            response: null,
            error: err.message || "Network or request error",
            errorCode: null,
            latencyMs: Date.now() - startTime
        };
    }
};

const getOPENROUTERAPIResponse = async (message) => {
    const startedAt = Date.now();

    const analysis = {
        configuredModels: MODEL_LIST,
        models: [],
        synthesis: {
            requestedModel: SYNTHESIS_MODEL,
            actualModel: null,
            status: "not_started",
            method: "Prompt-guided synthesis of successful model responses",
            candidateCount: 0,
            latencyMs: null,
            fallbackUsed: false,
            error: null,
            requestParameters: { ...GENERATION_PARAMETERS },
            synthesisCriteria: SYNTHESIS_CRITERIA
        },
        totalLatencyMs: null
    };

    try {
        console.log("\n========================================");
        console.log("       OMNIMIND AI STARTED");
        console.log("========================================");
        console.log("New user query received.");
        console.log(`Calling ${MODEL_LIST.length} AI models concurrently...\n`);

        const modelResults = await Promise.all(
            MODEL_LIST.map(model => callModel(model, message))
        );

        analysis.models = modelResults;
        for (const result of modelResults) {
    console.log(JSON.stringify({
        model: result.model,
        status: result.status,
        errorCode: result.errorCode,
        latencyMs: result.latencyMs
    }));
}

        const successfulResults = modelResults.filter(
            item => item.status === "success"
        );

        console.log("\n========================================");
        console.log("          MODEL RESULTS");
        console.log("========================================");
        console.log(`Configured models: ${MODEL_LIST.length}`);
        console.log(`Successful responses: ${successfulResults.length}`);
        console.log(
            `Failed/empty responses: ${MODEL_LIST.length - successfulResults.length}`
        );
        console.log("========================================\n");

        if (successfulResults.length === 0) {
            analysis.synthesis.status = "not_run";
            analysis.synthesis.error =
                "No usable model responses were available.";
            analysis.totalLatencyMs = Date.now() - startedAt;

            return {
                reply: "Sorry, all AI models are currently unavailable. Please try again.",
                analysis
            };
        }

        if (successfulResults.length === 1) {
            analysis.synthesis.status = "skipped";
            analysis.synthesis.error =
                "Only one usable response was available, so synthesis was skipped.";
            analysis.totalLatencyMs = Date.now() - startedAt;

            return {
                reply: successfulResults[0].response,
                analysis
            };
        }

        const combinedResponses = successfulResults
            .map((item, index) => {
                return `Candidate response ${index + 1}:\n${item.response}`;
            })
            .join("\n\n");

        const synthesisPrompt = `
You are synthesizing candidate answers to a user's question.

Original user question:
${message}

Candidate answers:
${combinedResponses}

Create one helpful final answer to the original question. Follow these criteria:

${SYNTHESIS_CRITERIA.map((criterion, index) =>
    `${index + 1}. ${criterion}`
).join("\n")}

Additional instructions:
- Do not reveal candidate model names.
- Do not simply concatenate the candidate answers.
- Do not claim that you have independently verified facts unless you actually have.
- Answer the original user question directly.
- Return only the final synthesized answer.
`;

        analysis.synthesis.status = "running";
        analysis.synthesis.candidateCount = successfulResults.length;

        const synthesisStartedAt = Date.now();

        console.log("Starting response synthesis...");
        console.log(`Candidate responses: ${successfulResults.length}`);
        console.log(`Requested synthesis endpoint: ${SYNTHESIS_MODEL}`);

        try {
            const synthesisResponse = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
                },
                body: JSON.stringify({
                    model: SYNTHESIS_MODEL,
                    messages: [
                        {
                            role: "user",
                            content: synthesisPrompt
                        }
                    ],
                    ...GENERATION_PARAMETERS
                })
            });

            const synthesisData = await synthesisResponse.json();

            analysis.synthesis.latencyMs =
                Date.now() - synthesisStartedAt;

            if (!synthesisResponse.ok) {
                analysis.synthesis.status = "failed";
                analysis.synthesis.actualModel =
                    synthesisData?.model || null;
                analysis.synthesis.error =
                    synthesisData?.error?.message ||
                    `HTTP ${synthesisResponse.status}`;
                analysis.synthesis.fallbackUsed = true;

                console.log("Synthesis failed:", synthesisResponse.status);
                console.log("Returning first successful candidate as fallback.");

                analysis.totalLatencyMs = Date.now() - startedAt;

                return {
                    reply: successfulResults[0].response,
                    analysis
                };
            }

            const finalAnswer =
                synthesisData?.choices?.[0]?.message?.content;

            analysis.synthesis.actualModel =
                synthesisData?.model || null;

            if (typeof finalAnswer !== "string" || !finalAnswer.trim()) {
                analysis.synthesis.status = "empty";
                analysis.synthesis.error =
                    "The synthesis endpoint returned an empty answer.";
                analysis.synthesis.fallbackUsed = true;

                analysis.totalLatencyMs = Date.now() - startedAt;

                return {
                    reply: successfulResults[0].response,
                    analysis
                };
            }

            analysis.synthesis.status = "success";
            analysis.totalLatencyMs = Date.now() - startedAt;

            console.log(
                "Synthesis completed using:",
                analysis.synthesis.actualModel || "model not reported"
            );

            return {
                reply: finalAnswer,
                analysis
            };
        } catch (err) {
            analysis.synthesis.status = "failed";
            analysis.synthesis.error =
                err.message || "Synthesis request failed.";
            analysis.synthesis.latencyMs =
                Date.now() - synthesisStartedAt;
            analysis.synthesis.fallbackUsed = true;
            analysis.totalLatencyMs = Date.now() - startedAt;

            return {
                reply: successfulResults[0].response,
                analysis
            };
        }
    } catch (err) {
        console.log("OmniMind error:", err);

        analysis.totalLatencyMs = Date.now() - startedAt;

        return {
            reply: "Sorry, something went wrong while generating the response.",
            analysis
        };
    }
};

export default getOPENROUTERAPIResponse;

// import "dotenv/config";


// const getOPENROUTERAPIResponse = async (message) => {
//     const models = [
//         // "poolside/laguna-s-2.1:free",
//         // "nvidia/nemotron-3-ultra-550b-a55b:free",
//         "liquid/lfm-2.5-2.6b:free",
//         // "google/gemma-4-31b-it:free",
//         "inclusionai/ling-3.0-flash-sante:free`",
//         "poolside/laguna-xs-2.1:free",
//         "nvidia/nemotron-3.5-super-vl:free",
//         "google/gemma-4-26b-a4b-it:free"
//     ];

//     const callModel = async (model) => {
//         console.log(`\nCalling model: ${model}`);

//         const options = {
//             method: "POST",
//             headers: {
//                 "Content-Type": "application/json",
//                 "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
//             },
//             body: JSON.stringify({
//                 model: model,
//                 messages: [
//                     {
//                         role: "user",
//                         content: message
//                     }
//                 ]
//             })
//         };

//         try {
//             const response = await fetch(
//                 "https://openrouter.ai/api/v1/chat/completions",
//                 options
//             );

//             const data = await response.json();

//             if (!response.ok) {
//                 console.log(`❌ ${model} failed`);
//                 console.log(data);
//                 return null;
//             }

//             const answer = data?.choices?.[0]?.message?.content || null;

//             if (answer) {
//                 console.log(`✅ ${model} responded successfully`);
//             } else {
//                 console.log(`❌ ${model} returned no answer`);
//             }

//             return answer;

//         } catch (err) {
//             console.log(`❌ Error with ${model}:`, err);
//             return null;
//         }
//     };

//     try {
//         console.log("\n========================================");
//         console.log("        OMNIMIND AI STARTED");
//         console.log("========================================");
//         console.log("User Query:", message);
//         console.log("Calling 5 AI models...\n");

//         const responses = await Promise.all(
//             models.map(model => callModel(model))
//         );

//         const validResponses = responses.filter(
//             response => response !== null
//         );

//         console.log("\n========================================");
//         console.log("        MODEL RESULTS");
//         console.log("========================================");
//         console.log(`Total models: ${models.length}`);
//         console.log(`Successful responses: ${validResponses.length}`);
//         console.log(`Failed responses: ${models.length - validResponses.length}`);
//         console.log("========================================\n");

//         if (validResponses.length === 0) {
//             console.log("❌ No model returned a response.");

//             return "Sorry, all AI models are currently unavailable. Please try again.";
//         }

//         if (validResponses.length === 1) {
//             console.log("Only one model responded.");
//             console.log("Returning its response directly.");

//             return validResponses[0];
//         }

//         const combinedResponses = validResponses
//             .map((response, index) => {
//                 return `
// ========== MODEL ${index + 1} ==========
// ${response}
// ========================================
// `;
//             })
//             .join("\n");

//         console.log("========================================");
//         console.log("     STARTING RESPONSE AGGREGATION");
//         console.log("========================================");
//         console.log(`Combining ${validResponses.length} model responses...`);

//         const synthesisPrompt = `
// You are the final response synthesizer for OmniMind AI.

// The user asked:

// "${message}"

// Multiple AI models generated the following responses:

// ${combinedResponses}

// Create ONE final answer for the user.

// Instructions:
// - Compare the responses carefully.
// - Use information that is consistent across the responses.
// - Remove duplicate information.
// - Resolve obvious contradictions using your reasoning.
// - Do not mention model names.
// - Do not mention that multiple models were used.
// - Do not mention Model 1, Model 2, or any internal process.
// - Do not simply concatenate the responses.
// - Give one clear, accurate and useful answer.
// - Answer the original user question directly.
// `;

//         const synthesisOptions = {
//             method: "POST",
//             headers: {
//                 "Content-Type": "application/json",
//                 "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
//             },
//             body: JSON.stringify({
//                  model: "openrouter/free",
//                  messages: [
//                     {
//                         role: "user",
//                         content: synthesisPrompt
//                     }
//                 ]
//             })
//         };

//         console.log("Sending responses to synthesis model...");

//         const synthesisResponse = await fetch(
//             "https://openrouter.ai/api/v1/chat/completions",
//             synthesisOptions
//         );

//         const synthesisData = await synthesisResponse.json();

//         if (!synthesisResponse.ok) {
//             console.log("❌ Synthesis model failed:");
//             console.log(synthesisData);

//             console.log("Returning first successful model response.");

//             return validResponses[0];
//         }

//         const finalAnswer =
//             synthesisData?.choices?.[0]?.message?.content;

//         if (!finalAnswer) {
//             console.log("❌ Synthesis model returned no answer.");
//             return validResponses[0];
//         }

//         console.log("\n========================================");
//         console.log("     OMNIMIND AGGREGATION COMPLETE");
//         console.log("========================================");
//         console.log("✅ Final aggregated response generated.");
//         console.log("========================================\n");

//         return finalAnswer;

//     } catch (err) {
//         console.log("❌ OmniMind aggregation error:", err);

//         return "Sorry, something went wrong while generating the response.";
//     }
// };

// export default getOPENROUTERAPIResponse;