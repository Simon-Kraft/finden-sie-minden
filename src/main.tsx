import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/vt323/400.css";
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/400-italic.css";
import "@fontsource/newsreader/600.css";
import "./ui/styles.css";
import { App } from "./ui/App";
import { installPaperGrain } from "./ui/grain";

installPaperGrain();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
