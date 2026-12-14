import React from "react";
import { Mark } from "./Kit.jsx";
export function Brand({ config }) {
  return (
    <span className="brand">
      <Mark variant={config.id} />
      {config.name}
    </span>
  );
}
export function download(text, name, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
