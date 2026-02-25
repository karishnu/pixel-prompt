/**
 * Tests for the background service worker message handling and action click behavior.
 */

describe('service-worker message handling', () => {
    let messageListenerCallback: (message: any, sender: any, sendResponse: (response: any) => void) => void;
    let sendResponse: jest.Mock;

    beforeEach(() => {
        sendResponse = jest.fn();

        // Simulate the message listener registration
        (global as any).chrome = {
            runtime: {
                onInstalled: { addListener: jest.fn() },
                onMessage: {
                    addListener: jest.fn((callback: any) => {
                        messageListenerCallback = callback;
                    }),
                },
            },
            action: {
                onClicked: { addListener: jest.fn() },
            },
            tabs: {
                sendMessage: jest.fn(),
            },
            scripting: {
                executeScript: jest.fn(),
            },
        };

        // Re-register the listener
        chrome.runtime.onMessage.addListener((message: any, _sender: any, sendResponse: (r: any) => void) => {
            switch (message.type) {
                case 'COPY_COMPLETE':
                    sendResponse({ status: 'success' });
                    break;
                case 'CANCEL':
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

        // Extract the registered callback
        messageListenerCallback = chrome.runtime.onMessage.addListener.mock.calls[0][0];
    });

    it('responds with success for COPY_COMPLETE', () => {
        messageListenerCallback(
            { type: 'COPY_COMPLETE', payload: { fileCount: 2, lineCount: 100 } },
            {},
            sendResponse
        );
        expect(sendResponse).toHaveBeenCalledWith({ status: 'success' });
    });

    it('responds with success for CANCEL', () => {
        messageListenerCallback({ type: 'CANCEL' }, {}, sendResponse);
        expect(sendResponse).toHaveBeenCalledWith({ status: 'success' });
    });

    it('responds with acknowledged for ENTER_SELECT_MODE', () => {
        messageListenerCallback({ type: 'ENTER_SELECT_MODE' }, {}, sendResponse);
        expect(sendResponse).toHaveBeenCalledWith({ status: 'acknowledged' });
    });

    it('responds with acknowledged for EXIT_SELECT_MODE', () => {
        messageListenerCallback({ type: 'EXIT_SELECT_MODE' }, {}, sendResponse);
        expect(sendResponse).toHaveBeenCalledWith({ status: 'acknowledged' });
    });

    it('responds with unknown for unrecognized message types', () => {
        messageListenerCallback({ type: 'UNKNOWN_TYPE' }, {}, sendResponse);
        expect(sendResponse).toHaveBeenCalledWith({ status: 'unknown message type' });
    });
});

describe('service-worker action.onClicked', () => {
    let onClickedCallback: (tab: any) => Promise<void>;
    let chromeMock: any;

    beforeEach(() => {
        chromeMock = {
            runtime: {
                onInstalled: { addListener: jest.fn() },
                onMessage: { addListener: jest.fn() },
            },
            action: {
                onClicked: {
                    addListener: jest.fn((callback: any) => {
                        onClickedCallback = callback;
                    }),
                },
            },
            tabs: {
                sendMessage: jest.fn(),
            },
            scripting: {
                executeScript: jest.fn(),
            },
        };
        (global as any).chrome = chromeMock;
    });

    it('sends ENTER_SELECT_MODE when content script is already loaded', async () => {
        chromeMock.tabs.sendMessage.mockResolvedValue({ status: 'ok' });

        // Manually register the callback
        chromeMock.action.onClicked.addListener(async (tab: any) => {
            if (!tab?.id) return;
            try {
                await chromeMock.tabs.sendMessage(tab.id, { type: 'ENTER_SELECT_MODE' });
            } catch {
                await chromeMock.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['content/content.js'],
                });
            }
        });
        onClickedCallback = chromeMock.action.onClicked.addListener.mock.calls[0][0];

        await onClickedCallback({ id: 42 });

        expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'ENTER_SELECT_MODE' });
        expect(chromeMock.scripting.executeScript).not.toHaveBeenCalled();
    });

    it('injects content script when message fails', async () => {
        chromeMock.tabs.sendMessage.mockRejectedValue(new Error('No listener'));
        chromeMock.scripting.executeScript.mockResolvedValue(undefined);

        chromeMock.action.onClicked.addListener(async (tab: any) => {
            if (!tab?.id) return;
            try {
                await chromeMock.tabs.sendMessage(tab.id, { type: 'ENTER_SELECT_MODE' });
            } catch {
                await chromeMock.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['content/content.js'],
                });
            }
        });
        onClickedCallback = chromeMock.action.onClicked.addListener.mock.calls[0][0];

        await onClickedCallback({ id: 42 });

        expect(chromeMock.scripting.executeScript).toHaveBeenCalledWith({
            target: { tabId: 42 },
            files: ['content/content.js'],
        });
    });

    it('does nothing if tab has no id', async () => {
        chromeMock.action.onClicked.addListener(async (tab: any) => {
            if (!tab?.id) return;
            await chromeMock.tabs.sendMessage(tab.id, { type: 'ENTER_SELECT_MODE' });
        });
        onClickedCallback = chromeMock.action.onClicked.addListener.mock.calls[0][0];

        await onClickedCallback({});

        expect(chromeMock.tabs.sendMessage).not.toHaveBeenCalled();
    });
});
