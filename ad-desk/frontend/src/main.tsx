import "@fontsource-variable/hanken-grotesk";
import { createRoot } from "react-dom/client";
import { Gate } from "./SignIn.tsx";
import "./style.css";

createRoot(document.getElementById("root")!).render(<Gate />);
