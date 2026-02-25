import { Message } from '../shared/types';

declare const chrome: any;

async function enterSelectMode(): Promise<void> {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeTab = tabs?.[0];
    if (!activeTab?.id) {
        window.close();
        return;
    }

    const tabId = activeTab.id;

    // Try sending message first (content script may already be loaded)
    try {
        await chrome.tabs.sendMessage(tabId, { type: 'ENTER_SELECT_MODE' } as Message);
        window.close();
    } catch {
        // Content script not loaded yet, inject it first
        await chrome.scripting.executeScript({
            target: { tabId },
            files: ['content/content.js'],
        });
        // Give it a moment to initialize, then send message
        await new Promise((r) => setTimeout(r, 100));
        try {
            await chrome.tabs.sendMessage(tabId, { type: 'ENTER_SELECT_MODE' } as Message);
        } catch (e) {
            console.error('Failed to enter select mode:', e);
        }
        window.close();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    enterSelectMode();
});