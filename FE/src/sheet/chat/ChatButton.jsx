import Styles from "./Chat.module.css";

// Opens the chat with the DM; above the round menu button, with the number of unread messages.
export default function ChatButton({ unread, onOpen }) {
  return (
    <button
      type="button"
      className={Styles.button}
      title="Chat s DM"
      aria-label={unread ? `Chat s DM, nepřečtené: ${unread}` : "Chat s DM"}
      onClick={onOpen}
    >
      💬
      {unread > 0 && (
        <span className={Styles.count} aria-hidden="true">
          {unread}
        </span>
      )}
    </button>
  );
}
