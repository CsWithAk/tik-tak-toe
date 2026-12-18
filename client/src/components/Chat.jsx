
import { useEffect, useRef, useState } from "react";
import "./Chat.css";

function Chat({ socket, game, playerId, messages, connected }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  const myPlayer = game.players.find(
    player => player && player.symbol === game.yourSymbol
  );

  const opponent = game.players.find(
    player => player && player.symbol !== game.yourSymbol
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages]);

  const sendMessage = event => {
    event.preventDefault();

    const messageText = text.trim();

    if (!messageText || !socket || !connected || sending) return;

    if (messageText.length > 1000) return;

    setSending(true);

    socket.emit("send-message", {
      roomCode: game.roomCode,
      playerId,
      text: messageText
    });

    setText("");
    setSending(false);
  };

  const handleKeyDown = event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      if (text.trim()) {
        event.currentTarget.form?.requestSubmit();
      }
    }
  };

  const formatTime = date => {
    if (!date) return "";

    return new Date(date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  return (
    <section className="chat-panel">
      <div className="chat-header">
        <div className="chat-header-info">
          <div className="chat-avatar">
            {opponent?.name?.charAt(0)?.toUpperCase() || "?"}
          </div>

          <div>
            <h3>{opponent?.name || "Waiting for opponent"}</h3>

            <span className="chat-online-status">
              <span
                className={
                  opponent?.connected
                    ? "chat-status-dot online"
                    : "chat-status-dot offline"
                }
              />

              {opponent?.connected ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        <div className="chat-room-code">
          {game.roomCode}
        </div>
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-icon">💬</div>
            <h4>No messages yet</h4>
            <p>Say hello to your opponent!</p>
          </div>
        ) : (
          messages.map(message => {
            const isMine = message.senderId === playerId;

            return (
              <div
                key={message._id}
                className={`chat-message-row ${
                  isMine ? "my-message-row" : "their-message-row"
                }`}
              >
                <div
                  className={`chat-message ${
                    isMine ? "my-message" : "their-message"
                  }`}
                >
                  {!isMine && (
                    <span className="chat-sender-name">
                      {message.senderName}
                    </span>
                  )}

                  <p>{message.text}</p>

                  <span className="chat-message-time">
                    {formatTime(message.createdAt)}
                    {isMine && <span className="chat-message-tick">✓</span>}
                  </span>
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      <form className="chat-input-area" onSubmit={sendMessage}>
        <textarea
          value={text}
          onChange={event => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            connected
              ? "Type a message..."
              : "Reconnecting to server..."
          }
          maxLength={1000}
          rows={1}
          disabled={!connected || !opponent}
        />

        <button
          type="submit"
          disabled={!connected || !opponent || !text.trim() || sending}
          aria-label="Send message"
        >
          ➤
        </button>
      </form>

      {/* <div className="chat-footer">
        {myPlayer?.name || "You"} · Messages are saved
      </div> */}
    </section>
  );
}

export default Chat;
