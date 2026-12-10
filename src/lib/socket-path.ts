// Socket.IO is mounted by a normal Next API route (used as the bootstrap), but the
// Engine.IO endpoint itself must not match a Next route: Next 16's `upgrade` handler
// calls `socket.end()` for upgrade requests that resolve to an app/pages route, which
// kills the WebSocket handshake after the probe. Keeping it on `/socket.io` leaves the
// upgrade to the Socket.IO listener that engine.io installs on the HTTP server.
export const SOCKET_PATH = "/socket.io"
