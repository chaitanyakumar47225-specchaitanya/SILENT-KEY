import { jsx as _jsx } from "react/jsx-runtime";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./app.js";

// Apply saved theme immediately on startup
try {
    const savedTheme = localStorage.getItem('silentKeyTheme');
    if (savedTheme && savedTheme !== 'obsidian') {
        document.documentElement.setAttribute('data-theme', savedTheme);
    }
} catch (e) {}

ReactDOM.createRoot(document.getElementById("root")).render(
    _jsx(BrowserRouter, { children: _jsx(App, {}) })
);
