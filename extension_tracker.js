"use strict";

const ExtensionTracker = (() => {
    const STORAGE_KEY = "extension_audit_log";
    const INVENTORY_KEY = "extension_audit_inventory";
    const MAX_EVENTS = 5000;

    let queue = Promise.resolve();
    let initialized = false;

    function serialize(info) {
        return {
            id: info.id,
            name: info.name || "Unknown",
            version: info.version || "Unknown",
            enabled: Boolean(info.enabled),
            type: info.type || "unknown",
            installType: info.installType || "unknown",
            permissions: [...(info.permissions || [])].sort(),
            hostPermissions: [...(info.hostPermissions || [])].sort()
        };
    }

    async function getInventory() {
        const extensions = await chrome.management.getAll();
        const inventory = {};

        for (const extension of extensions) {
            if (extension.id) {
                inventory[extension.id] = serialize(extension);
            }
        }

        return inventory;
    }

    async function record(type, extension, details = {}) {
        const data = await chrome.storage.local.get(STORAGE_KEY);
        const events = data[STORAGE_KEY] || [];

        events.unshift({
            id: crypto.randomUUID(),
            type,
            timestamp: new Date().toISOString(),
            extension: extension || null,
            details
        });

        if (events.length > MAX_EVENTS) {
            events.length = MAX_EVENTS;
        }

        await chrome.storage.local.set({
            [STORAGE_KEY]: events
        });

        if (typeof queueEvent === "function") {
            const res = await queueEvent({
                type: `extension_${type}`,
                data: { extension: extension || null, details }
            });
            if (res?.success && typeof synchronize === "function") {
                await synchronize().catch(console.error);
            }
        }
    }

    async function saveInventory(inventory) {
        await chrome.storage.local.set({
            [INVENTORY_KEY]: inventory
        });
    }

    async function reconcile() {
        const data = await chrome.storage.local.get([
            INVENTORY_KEY,
            "extension_audit_initialized"
        ]);

        const current = await getInventory();

        if (!data.extension_audit_initialized) {
            await saveInventory(current);

            await record("baseline", null, {
                extensionCount: Object.keys(current).length,
                extensions: Object.values(current)
            });

            await chrome.storage.local.set({
                extension_audit_initialized: true
            });

            initialized = true;
            return;
        }

        const previous = data[INVENTORY_KEY] || {};

        for (const [id, extension] of Object.entries(current)) {
            const old = previous[id];

            if (!old) {
                await record("installed", extension);
                continue;
            }

            if (old.version !== extension.version) {
                await record("updated", extension, {
                    previousVersion: old.version,
                    currentVersion: extension.version
                });
            }

            if (old.enabled !== extension.enabled) {
                await record(
                    extension.enabled ? "enabled" : "disabled",
                    extension
                );
            }
        }

        for (const [id, extension] of Object.entries(previous)) {
            if (!current[id]) {
                await record("removed", extension);
            }
        }

        await saveInventory(current);
        initialized = true;
    }

    function schedule(operation) {
        queue = queue.then(operation).catch(error => {
            console.error("[ExtensionTracker]", error);
        });

        return queue;
    }

    function registerListeners() {
        chrome.management.onInstalled.addListener(info => {
            schedule(async () => {
                await reconcile();
            });
        });

        chrome.management.onUninstalled.addListener(id => {
            schedule(async () => {
                const data = await chrome.storage.local.get(INVENTORY_KEY);
                const inventory = data[INVENTORY_KEY] || {};
                const extension = inventory[id];

                if (extension) {
                    await record("removed", extension);
                    delete inventory[id];
                    await saveInventory(inventory);
                }
            });
        });

        chrome.management.onEnabled.addListener(info => {
            schedule(() => reconcile());
        });

        chrome.management.onDisabled.addListener(info => {
            schedule(() => reconcile());
        });

        chrome.runtime.onStartup.addListener(() => {
            schedule(() => reconcile());
        });

        chrome.runtime.onInstalled.addListener(() => {
            schedule(() => reconcile());
        });
    }

    async function getEvents() {
        const data = await chrome.storage.local.get(STORAGE_KEY);
        return data[STORAGE_KEY] || [];
    }

    async function getExtensions() {
        return getInventory();
    }

    async function clearEvents() {
        await chrome.storage.local.set({
            [STORAGE_KEY]: []
        });
    }

    registerListeners();

    schedule(reconcile);

    return {
        getEvents,
        getExtensions,
        clearEvents,
        refresh: () => schedule(reconcile)
    };
})();
