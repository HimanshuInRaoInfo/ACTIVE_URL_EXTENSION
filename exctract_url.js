const WebSocket = require('ws');
const http = require('http');
const Store = require('electron-store');

// Track current tab state and timing
let currentTab = null;
let lastSaveTime = null;
let checkInterval = null;

const store = new Store();
const WS_PORT = 8765;
const SAVE_INTERVAL = 10000; // 10 seconds in milliseconds

// Track last tab update time
let lastTabUpdateTime = 0;
let activeWsConnection = null;

function isSameTab(tab1, tab2) {
    if (!tab1 || !tab2) return false;
    return tab1.title === tab2.title &&
        tab1.url === tab2.url &&
        tab1.profile === tab2.profile;
}

function updateTabTiming(newTab, forceSave = false) {
    const now = new Date().toISOString();

    // If this is a new tab or force save, save it
    if (!currentTab || !isSameTab(currentTab, newTab) || forceSave) {
        if (currentTab) {
            // Update out_time of current tab before switching
            currentTab.out_time = now;
            saveToStore(currentTab);
        }

        // Start tracking new tab
        currentTab = {
            ...newTab,
            in_time: now,
            out_time: null
        };
        lastSaveTime = now;

        // For new tabs, save initial record
        saveToStore(currentTab);
    } else if (currentTab) {
        // Same tab, update out_time and save on interval
        currentTab.out_time = now;
        saveToStore(currentTab);

        // Update in_time for next interval to be previous out_time
        currentTab.in_time = now;
        lastSaveTime = now;
    }
}

function saveToStore(data) {
    if (!data) return;

    const today = new Date().toISOString().slice(0, 10);
    const key = `data.${today}`;    

    try {
        let existingData = store.get(key, []);
        existingData.push({ ...data }); // Clone to avoid reference issues
        store.set(key, existingData);
    } catch (err) {
        console.error('❌ Error saving data:', err);
    }
}

function saveResult(data) {
    const item = normalizeIncoming(data);
    if (item) {
        updateTabTiming(item);
    }
}

function normalizeIncoming(tab) {
    if (!tab) return null;
    const title = (tab.title || '')
    const url = (tab.url || '')
    const profile = tab.profile || tab.profileName || '';

    const item = {
        title: title,
        profile: profile,
        url: url,
    };
    
    return item;
}

function startWebSocketServer(port = WS_PORT) {
    // Create a basic HTTP server that accepts POST / with JSON payload
    const server = http.createServer((req, res) => {
        if (req.method === 'POST') {
            let body = '';
            req.on('data', chunk => { body += chunk.toString(); });
            req.on('end', () => {
                try {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: true }));
                } catch (err) {
                    console.warn('Invalid JSON POST payload:', err);
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ ok: false, error: 'invalid json' }));
                }
            });
            return;
        }
        // For other requests, return simple info
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ws: true }));
    });

    // Attach WebSocket server to the same HTTP server so both use one port
    const wss = new WebSocket.Server({ server });

    wss.on('connection', (ws, req) => {
        const remote = req.socket.remoteAddress + ':' + req.socket.remotePort;
        console.log('WebSocket extension connected:', remote);

        ws.on('message', (message) => {
            try {
                const payload = JSON.parse(message.toString());                
                if (payload && payload.title && payload.url) {
                    lastTabUpdateTime = Date.now();
                    if (payload) { saveResult(payload); }
                }
            } catch (err) {
                console.warn('Invalid message from extension (ws):', err);
            }
        });

        ws.on('close', () => {
            console.log('WebSocket extension disconnected:', remote);
            if (activeWsConnection === ws) {
                activeWsConnection = null;
            }
        });

        ws.on('error', (err) => {
            console.warn('WebSocket error:', err);
        });

        // Track active connection
        activeWsConnection = ws;
    });

    server.listen(port, '127.0.0.1', () => {
        console.log(`HTTP+WebSocket server listening on http://127.0.0.1:${port}`);
    });

    server.on('error', (err) => {
        console.error('HTTP server error:', err);
    });

    return { server, wss };
}

function requestCurrentTab() {
    if (activeWsConnection && activeWsConnection.readyState === WebSocket.OPEN) {
        console.log('Requesting current tab info from extension...');
        activeWsConnection.send(JSON.stringify({ type: 'GET_CURRENT_TAB' }));
    } else {
        console.warn('No active WebSocket connection to request tab');
    }
}

// Start server automatically when this module is required by main process
try {
    startWebSocketServer();
    // Set up interval for regular saves and tab checks
    checkInterval = setInterval(() => {
        console.log("Requesting current tab")
        requestCurrentTab();
    }, SAVE_INTERVAL);
} catch (err) {
    console.warn('Failed to start WebSocket server for extension communication:', err);
}

module.exports = { startWebSocketServer };