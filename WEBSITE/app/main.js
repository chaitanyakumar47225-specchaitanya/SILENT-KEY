import { jsx as _jsx } from "react/jsx-runtime";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./app.js?v=14.9.788";

ReactDOM.createRoot(document.getElementById("root")).render(
    _jsx(BrowserRouter, { children: _jsx(App, {}) })
);
