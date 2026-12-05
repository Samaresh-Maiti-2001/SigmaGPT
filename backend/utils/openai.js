const OpenAI = require("openai");
require("dotenv").config();

const client = new OpenAI({
  baseURL: "https://api.aicredits.in/v1",
  apiKey: process.env.OPENAI_API_KEY,
});

async function getOpenaiResponse(messages) {
  try {
    const response = await client.chat.completions.create({
      model: "openai/gpt-4o-mini",

      messages: [
        {
          role: "system",
          content: `
You are SigmaGPT, a helpful AI assistant.

The messages following this instruction are the conversation history
provided by the application.

Use that conversation history to answer the user's current question.

If the user has provided their name or other information earlier in
the conversation, you may use that information when answering later
questions in the same thread.

Do not claim that you cannot remember the conversation when the
relevant information is present in the messages provided to you.

You only know information that is present in the conversation history
or in the current user message.
          `.trim(),
        },

        ...messages,
      ],

      max_tokens: 512,
      stream: true,
    });

    // const content = response?.choices?.[0]?.message?.content;
    // if (!content) {
    //   throw new Error("Model returned an empty response");
    // }
    // return content.trim();

    return response;
  } catch (error) {
    console.error("========== AI API ERROR ==========");
    console.error("Message:", error.message);
    console.error("Status:", error.status);
    console.error("Response:", error.response?.data);
    console.error("==================================");

    throw error;
  }
}

module.exports = getOpenaiResponse;
