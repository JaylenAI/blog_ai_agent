import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { watchLayout } from "./services/layout-mode";
import "./styles/global.css";
import "./styles/app.css";

watchLayout();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
