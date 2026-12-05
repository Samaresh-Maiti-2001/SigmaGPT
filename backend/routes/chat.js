const express = require("express");

const router = express.Router();

const Thread = require("../models/Thread");
const getOpenaiResponse = require("../utils/openai.js");

// TEST ROUTE

router.post("/test", async (req, res) => {
  try {
    const { threadId } = req.body;

    if (!threadId) {
      return res.status(400).json({
        error: "threadId is required",
      });
    }

    const thread = new Thread({
      threadId: threadId,
      title: "testing thread2",
    });

    await thread.save();

    res.json({
      message: "Thread saved successfully",
      thread,
    });
  } catch (err) {
    console.error("TEST ROUTE ERROR:", err);

    res.status(500).json({
      error: "Failed to save in DB.",
    });
  }
});

// GET ALL THREADS

router.get("/threads", async (req, res) => {
  try {
    const threads = await Thread.find({}).sort({ updatedAt: -1 });

    res.json(threads);
  } catch (err) {
    console.error("GET THREADS ERROR:", err);

    res.status(500).json({
      error: "Failed to fetch threads",
    });
  }
});

// GET ONE THREAD

router.get("/threads/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const thread = await Thread.findOne({
      threadId: id,
    });

    if (!thread) {
      return res.status(404).json({
        error: "Thread not found!",
      });
    }

    res.json(thread);
  } catch (err) {
    console.error("GET THREAD ERROR:", err);

    res.status(500).json({
      error: "Something went wrong!",
    });
  }
});

// DELETE THREAD

router.delete("/threads/:threadId", async (req, res) => {
  const { threadId } = req.params;

  try {
    const deletedThread = await Thread.findOneAndDelete({
      threadId: threadId,
    });

    if (!deletedThread) {
      return res.status(404).json({
        error: "Thread does not exist!",
      });
    }

    res.json({
      success: "Thread deleted successfully.",
    });
  } catch (err) {
    console.error("DELETE THREAD ERROR:", err);

    res.status(500).json({
      error: "Something went wrong!",
    });
  }
});

// CHAT

// router.post("/chat", async (req, res) => {
//   const { threadId, message } = req.body;

//   if (!threadId || !message) {
//     return res.status(400).json({
//       error: "threadId and message are required!",
//     });
//   }

//   try {
//     let thread = await Thread.findOne({
//       threadId: threadId,
//     });

//     if (!thread) {
//       thread = new Thread({
//         threadId: threadId,
//         title: message,
//         messages: [],
//       });
//     }

//     const userMessage = {
//       role: "user",
//       content: message,
//     };

//     const messagesForModel = [
//       ...thread.messages.map((msg) => ({
//         role: msg.role,
//         content: msg.content,
//       })),

//       userMessage,
//     ];

//     const assistantReply = await getOpenaiResponse(messagesForModel);

//     if (!assistantReply) {
//       return res.status(500).json({
//         error: "Model returned an empty response",
//       });
//     }

//     thread.messages.push(userMessage);

//     thread.messages.push({
//       role: "assistant",
//       content: assistantReply,
//     });

//     thread.updatedAt = new Date();

//     await thread.save();

//     res.json({
//       reply: assistantReply,
//     });
//   } catch (err) {
//     console.error("=================================");
//     console.error("CHAT ERROR");
//     console.error("Message:", err.message);
//     console.error("Status:", err.status);
//     console.error("Response:", err.response?.data);
//     console.error("Stack:", err.stack);
//     console.error("=================================");

//     res.status(500).json({
//       error: "Internal server error",
//       details: err.message,
//     });
//   }
// });
router.post("/chat", async (req, res) => {
  const { threadId, message } = req.body;

  if (!threadId || !message) {
    return res.status(400).json({
      error: "threadId and message are required!",
    });
  }

  try {
    // SSE headers
    res.setHeader("Content-Type", "text/event-stream");

    res.setHeader("Cache-Control", "no-cache");

    res.setHeader("Connection", "keep-alive");

    // Find thread
    let thread = await Thread.findOne({
      threadId,
    });

    if (!thread) {
      thread = new Thread({
        threadId,
        title: message,
        messages: [],
      });
    }

    // Current user message
    const userMessage = {
      role: "user",
      content: message,
    };

    // Conversation history
    const messagesForModel = [
      ...thread.messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),

      userMessage,
    ];

    // Get GPT stream
    const stream = await getOpenaiResponse(messagesForModel);

    // Store complete response
    let assistantReply = "";

    // Receive GPT chunks
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;

      if (!content) {
        continue;
      }

      // Add to complete response
      assistantReply += content;

      // Send chunk to browser/client
      res.write(
        `data: ${JSON.stringify({
          content,
        })}\n\n`,
      );
    }

    // Save user message
    thread.messages.push(userMessage);

    // Save assistant response
    thread.messages.push({
      role: "assistant",
      content: assistantReply,
    });

    thread.updatedAt = new Date();

    await thread.save();

    // Tell client we're finished
    res.write(`data: [DONE]\n\n`);

    res.end();
  } catch (error) {
    console.error(error);

    res.write(
      `data: ${JSON.stringify({
        error: error.message,
      })}\n\n`,
    );

    res.end();
  }
});

module.exports = router;
