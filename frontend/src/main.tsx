import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startApp } from "./services/startup";
import "./styles/global.css";
import "./styles/app.css";

startApp();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
