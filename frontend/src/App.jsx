import { useEffect, useRef, useState } from "react";
import "./styles.css";

const API_BASE = "http://localhost:3000/api";

function makeThreadId() {
  return `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [threadId, setThreadId] = useState(makeThreadId);
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const abortRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    loadThreads();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadThreads() {
    try {
      const response = await fetch(`${API_BASE}/threads`);
      if (!response.ok) throw new Error("Failed to load threads");
      const data = await response.json();
      setThreads(data);
    } catch (err) {
      console.error(err);
    }
  }

  async function openThread(id) {
    if (loading) return;

    try {
      setError("");
      const response = await fetch(
        `${API_BASE}/threads/${encodeURIComponent(id)}`,
      );
      if (!response.ok) throw new Error("Failed to load thread");

      const thread = await response.json();
      setThreadId(thread.threadId);
      setMessages(
        (thread.messages || []).map((msg) => ({
          role: msg.role,
          content: msg.content,
        })),
      );
    } catch (err) {
      setError(err.message);
    }
  }

  function newChat() {
    if (loading) return;
    setThreadId(makeThreadId());
    setMessages([]);
    setInput("");
    setError("");
  }

  async function deleteThread(id) {
    if (loading) return;

    try {
      const response = await fetch(
        `${API_BASE}/threads/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );

      if (!response.ok) throw new Error("Failed to delete thread");

      if (id === threadId) newChat();
      await loadThreads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function sendMessage(event) {
    event?.preventDefault();

    const message = input.trim();
    if (!message || loading) return;

    setInput("");
    setError("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: message },
      { role: "assistant", content: "" },
    ]);

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          threadId,
          message,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let details = `Request failed (${response.status})`;
        try {
          const data = await response.json();
          details = data.error || data.details || details;
        } catch {}
        throw new Error(details);
      }

      if (!response.body) {
        throw new Error("Streaming is not supported by this browser.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const eventText of events) {
          const line = eventText
            .split("\n")
            .find((line) => line.startsWith("data:"));

          if (!line) continue;

          const payload = line.slice(5).trim();

          if (payload === "[DONE]") continue;

          try {
            const data = JSON.parse(payload);

            if (data.error) {
              throw new Error(data.error);
            }

            if (data.content) {
              setMessages((prev) => {
                const next = [...prev];
                const last = next.length - 1;

                if (next[last]?.role === "assistant") {
                  next[last] = {
                    ...next[last],
                    content: next[last].content + data.content,
                  };
                }

                return next;
              });
            }
          } catch (parseError) {
            if (parseError instanceof SyntaxError) {
              console.warn("Skipping malformed SSE event:", payload);
            } else {
              throw parseError;
            }
          }
        }
      }

      await loadThreads();
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error(err);
        setError(err.message);

        setMessages((prev) => {
          const next = [...prev];
          if (
            next[next.length - 1]?.role === "assistant" &&
            !next[next.length - 1].content
          ) {
            next.pop();
          }
          return next;
        });
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  function stopGeneration() {
    abortRef.current?.abort();
    setLoading(false);
  }

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>
        <div className="sidebar-top">
          <button className="new-chat" onClick={newChat}>
            <span>＋</span>
            <span>New chat</span>
          </button>

          <button
            className="icon-button mobile-toggle"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            ×
          </button>
        </div>

        <div className="thread-heading">Recent chats</div>

        <div className="thread-list">
          {threads.length === 0 ? (
            <div className="empty-threads">No saved chats yet.</div>
          ) : (
            threads.map((thread) => (
              <div
                className={`thread-item ${
                  thread.threadId === threadId ? "active" : ""
                }`}
                key={thread.threadId}
              >
                <button
                  className="thread-open"
                  onClick={() => openThread(thread.threadId)}
                  title={thread.title}
                >
                  {thread.title || "New chat"}
                </button>

                <button
                  className="thread-delete"
                  onClick={() => deleteThread(thread.threadId)}
                  aria-label="Delete chat"
                  title="Delete chat"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-footer">SigmaGPT</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-button"
            onClick={() => setSidebarOpen((value) => !value)}
            aria-label="Toggle sidebar"
          >
            ☰
          </button>
          <div className="brand">SigmaGPT</div>
          <div className="thread-id">{threadId}</div>
        </header>

        <section className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="logo">
                <img src="sigmagpt.png" alt="SigmaGPT image" />
              </div>
              <h1>How can I help you?</h1>
              <p>Ask SigmaGPT anything.</p>

              <div className="suggestions">
                <button onClick={() => setInput("Explain RAG in simple terms")}>
                  Explain RAG in simple terms
                </button>
                <button
                  onClick={() =>
                    setInput("What is SSE and why use it for AI streaming?")
                  }
                >
                  Explain SSE streaming
                </button>
                <button
                  onClick={() =>
                    setInput("Help me design a MERN AI application")
                  }
                >
                  Design a MERN AI app
                </button>
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, index) => (
                <div className={`message-row ${message.role}`} key={index}>
                  <div className={`avatar ${message.role}`}>
                    {message.role === "user" ? (
                      "You"
                    ) : (
                      <img src="sigmagpt.png" className="chat-logo"></img>
                    )}
                  </div>

                  <div className="message-content">
                    {message.content || (
                      <span className="typing">
                        <span></span>
                        <span></span>
                        <span></span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </section>

        {error && <div className="error">{error}</div>}

        <form className="composer-wrap" onSubmit={sendMessage}>
          <div className="composer">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage(event);
                }
              }}
              placeholder="Message SigmaGPT..."
              rows="1"
              disabled={loading}
            />

            {loading ? (
              <button
                type="button"
                className="send stop"
                onClick={stopGeneration}
                title="Stop generating"
              >
                ■
              </button>
            ) : (
              <button
                type="submit"
                className="send"
                disabled={!input.trim()}
                title="Send message"
              >
                ↑
              </button>
            )}
          </div>

          <div className="composer-hint">
            SigmaGPT can make mistakes. Check important information.
          </div>
        </form>
      </main>
    </div>
  );
}
