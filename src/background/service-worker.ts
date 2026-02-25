import { Message } from '../shared/types';

declare const chrome: any;

chrome.runtime.onInstalled.addListener(() => {
    console.log('Extension installed');
});

// When the extension icon is clicked, inject content script and enter select mode directly
chrome.action.onClicked.addListener(async (tab: any) => {
    if (!tab?.id) return;

    const tabId = tab.id;

    // Try sending message first (content script may already be loaded)
    try {
        await chrome.tabs.sendMessage(tabId, { type: 'ENTER_SELECT_MODE' } as Message);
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
    }
});

chrome.runtime.onMessage.addListener((message: Message, sender: any, sendResponse: (response: any) => void) => {
    switch (message.type) {
        case 'COPY_COMPLETE':
            console.log('Copy complete:', message.payload);
            sendResponse({ status: 'success' });
            break;
        case 'CANCEL':
            console.log('Selection cancelled');
            sendResponse({ status: 'success' });
            break;
        case 'ENTER_SELECT_MODE':
        case 'EXIT_SELECT_MODE':
            sendResponse({ status: 'acknowledged' });
            break;
        default:
            sendResponse({ status: 'unknown message type' });
    }
});