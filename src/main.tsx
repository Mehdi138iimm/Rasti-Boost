import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { useThemeStore } from "./store/useThemeStore";
import { useSoundStore } from "./store/useSoundStore";

// Apply saved theme, animation and sound preferences before the first paint.
useThemeStore.getState().init();
useSoundStore.getState().init();

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
