// Background service worker for Active Tab Sender extension
// Listens for active tab changes and sends {title, url} to the Electron app via WebSocket.

const HTTP_URL = 'http://127.0.0.1:8765/';
const WS_URL = 'ws://127.0.0.1:8765';

let wsConnection = null;
let reconnectTimer = null;

function connectWebSocket() {
    if (wsConnection && wsConnection.readyState !== WebSocket.CLOSED) {
        return; // Already connected or connecting
    }

    try {
        wsConnection = new WebSocket(WS_URL);

        wsConnection.onopen = () => {
            console.log('WebSocket connected to Electron app');
            if (reconnectTimer) {
                clearInterval(reconnectTimer);
                reconnectTimer = null;
            }
        };

        wsConnection.onclose = () => {
            console.log('WebSocket disconnected, will retry...');
            wsConnection = null;
            if (!reconnectTimer) {
                reconnectTimer = setInterval(connectWebSocket, 5000);
            }
        };

        wsConnection.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);
                if (message.type === 'GET_CURRENT_TAB') {
                    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                        if (tabs && tabs[0]) { sendActiveTab(tabs[0]); }
                    });
                }
            } catch (err) {
                console.warn('Invalid WebSocket message:', err);
            }
        };

        wsConnection.onerror = (error) => {
            console.warn('WebSocket error:', error);
        };

    } catch (err) {
        console.warn('WebSocket connection failed:', err);
        if (!reconnectTimer) {
            reconnectTimer = setInterval(connectWebSocket, 5000);
        }
    }
}

// Initial connection
connectWebSocket();

async function sendPayload(payload) {
    const body = JSON.stringify(payload);

    // Try a simple POST with a small retry. Service worker fetch is reliable for MV3.
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const resp = await fetch(HTTP_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                // no-cors would hide errors; we want the real response
            });
            if (resp && resp.ok) return true;
        } catch (err) {
            // ignore and retry after brief backoff
            await new Promise(r => setTimeout(r, 200 * (attempt + 1)));
        }
    }
    // If all retries fail, console.warn so developer can inspect extension background log.
    console.warn('Failed to POST active tab to Electron after retries');
    return false;
}

function sendActiveTab(tab) {
    console.log("Tab information", tab)
    if (!tab) return;
    const payload = {
        title: tab.title || '',
        url: tab.url || '',
        profile: ''
    };

    // Try WebSocket first
    if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
        wsConnection.send(JSON.stringify(payload));
        return;
    }

    // Fallback to HTTP POST
    void sendPayload(payload);
}

// // onActivated: user switches tabs
// chrome.tabs.onActivated.addListener(async (activeInfo) => {
//   try {
//     const tab = await chrome.tabs.get(activeInfo.tabId);
//     sendActiveTab(tab);
//   } catch (err) {
//     console.warn('tabs.get failed', err);
//   }
// });

// // onUpdated: tab URL or title changes
// chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
//   if (changeInfo.title || changeInfo.url) {
//     sendActiveTab(tab);
//   }
// });

// window focus change: send active tab in newly focused window
// chrome.windows.onFocusChanged.addListener(async (windowId) => {
//   try {
//     if (windowId === chrome.windows.WINDOW_ID_NONE) return;
//     const tabs = await chrome.tabs.query({ active: true, windowId });
//     if (tabs && tabs[0]) sendActiveTab(tabs[0]);
//   } catch (err) {
//     console.warn('windows.onFocusChanged handler error', err);
//   }
// });

// On install/startup, send currently active tab once so Electron has initial state
// chrome.runtime.onStartup.addListener(async () => {
//   try {
//     const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
//     if (tabs && tabs[0]) sendActiveTab(tabs[0]);
//   } catch (err) {
//     console.warn('runtime.onStartup error', err);
//   }
// });

// chrome.runtime.onInstalled.addListener(() => {
//   // send once on install as well
//   chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
//     if (tabs && tabs[0]) sendActiveTab(tabs[0]);
//   });
// });
