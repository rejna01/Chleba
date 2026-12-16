import { useEffect, useRef } from "react";
import Styles from "../ViewsPanel.module.css";

// A window over the sheet. `keepOpen`: a click beside it doesn't close it (unsaved changes).
export default function Panel({ title, onClose, keepOpen = false, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={Styles.panel}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault(); // closed by React, so the sheet knows about it
        onClose();
      }}
      onClick={(e) => e.target === ref.current && !keepOpen && onClose()}
    >
      <div className={Styles.content}>
        <div className={Styles.row}>
          <h2 className={Styles.grow}>{title}</h2>
          <button type="button" onClick={onClose}>
            Zavřít
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
