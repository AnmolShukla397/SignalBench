import React, { useState } from "react";
import { Dialog, Field, Profile } from "./Kit.jsx";
import { Brand, download } from "./UI.jsx";
export const jsonDownload = (data, name) =>
  download(JSON.stringify(data, null, 2), name, "application/json");
export async function fileText(file, max = 100000) {
  if (!file) return "";
  if (file.size > max)
    throw Error("File limit: " + Math.round(max / 1000) + " KB.");
  return file.text();
}
export function AccountBar({ config, ws, children }) {
  return (
    <header className="account-bar">
      <Brand config={config} />
      {children}
      <Profile ws={ws} config={config} />
    </header>
  );
}
export function DeleteDialog({ record, ws, onClose }) {
  return (
    <Dialog title="Delete saved work?" onClose={onClose}>
      <p>
        Delete “{record.title}” from this account? Export your data first if you
        need a copy.
      </p>
      <div className="dialog-actions">
        <button onClick={onClose}>Keep it</button>
        <button
          className="danger"
          disabled={ws.busy}
          onClick={async () => {
            if (await ws.remove(record)) onClose();
          }}
        >
          Delete permanently
        </button>
      </div>
    </Dialog>
  );
}
export function NoteDialog({ record, ws, onClose }) {
  const [note, setNote] = useState(record.note);
  return (
    <Dialog title="Assumptions note" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await ws.act(record, "note", { note })) onClose();
        }}
      >
        <Field label="Scenario note">
          <textarea
            rows="6"
            value={note}
            maxLength="3000"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={ws.busy}>
            Save note
          </button>
        </div>
      </form>
    </Dialog>
  );
}
