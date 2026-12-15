import React from "react";
import ReactDOM from "react-dom/client";
import { OverlayApp } from "./OverlayApp";
import "./overlay.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root");
}

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <OverlayApp />
  </React.StrictMode>,
);
