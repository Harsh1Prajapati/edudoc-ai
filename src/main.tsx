import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/stix-two-text/wght.css";
import "@fontsource-variable/stix-two-text/wght-italic.css";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App.tsx";
import "./ui/style.css";

createRoot(document.getElementById("root")!).render(<App />);
