# Refresh and cache rules

PACD Dashboard has no recurring refetch timer and no live transport.

- Initial navigation fetches the required bounded queries.
- A successful local mutation replaces returned detail state and invalidates affected list, overview, and notification keys.
- Page navigation, browser focus, visibility restoration, and reconnect reconcile active queries once.
- Manual Refresh remains available.
- TanStack Query `refetchInterval` is always false.
- Do not use `setInterval`, SSE, WebSocket, pulse polling, or window reload for synchronization.
- Clear private caches after sign-out, role change, deactivation, or identity change.
- Do not persist private API records or signed file URLs to shared browser storage.

Notifications are ordinary recipient-authorized database records. They are not a delivery guarantee and contain no business payload.
