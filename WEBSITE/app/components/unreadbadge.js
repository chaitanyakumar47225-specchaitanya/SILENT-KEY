import { jsx as _jsx } from "react/jsx-runtime";
export default function UnreadBadge({ count = 0 }) {
    if (!count || count <= 0)
        return null;
    return _jsx("div", { className: "badge", children: count > 99 ? "99+" : count });
}
