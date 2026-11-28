self.addEventListener("notificationclick", event => {
    event.notification.close();

    event.waitUntil((async () => {
        const scope = self.registration.scope;
        const requested = new URL(event.notification.data?.target || "dashboard.html", scope);
        const target = requested.href.startsWith(scope) ? requested.href : new URL("dashboard.html", scope).href;
        const tabs = (await clients.matchAll({ type: "window", includeUncontrolled: true }))
            .filter(tab => tab.url.startsWith(scope));
        const matching = tabs.find(tab => tab.url === target);
        if (matching) return matching.focus();

        const current = tabs.find(tab => tab.focused) || tabs[0];
        if (current) {
            const navigated = await current.navigate(target);
            if (navigated) return navigated.focus();
        }
        return clients.openWindow(target);
    })());
});
