import { app, BrowserWindow, ipcMain, protocol, net } from 'electron'
import * as path from 'path'
import { setupIpc } from '../src/backend/ipcHandlers'
import { FolderWatcher } from '../src/backend/watcher'
import { upsertVideo, removeVideo } from '../src/backend/videoService'
import prisma from '../src/backend/db'

process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

let win: BrowserWindow | null

function createWindow() {
    win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
        },
        titleBarStyle: 'hidden',
        titleBarOverlay: {
            color: '#0f172a',
            symbolColor: '#f8fafc',
        },
        backgroundColor: '#0f172a',
    })

    if (process.env.VITE_DEV_SERVER_URL) {
        win.loadURL(process.env.VITE_DEV_SERVER_URL)
        win.webContents.openDevTools()
    } else if (process.env.DIST) {
        win.loadFile(path.join(process.env.DIST, 'index.html'))
    }
}

// Register privileges for the media protocol
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'media',
        privileges: {
            secure: true,
            supportFetchAPI: true,
            bypassCSP: true,
            stream: true,
            standard: true
        }
    }
])

app.whenReady().then(async () => {
    const watcher = new FolderWatcher(
        async (pathStr) => {
            const dirs = await prisma.directory.findMany();
            for (const dir of dirs) {
                if (pathStr.startsWith(dir.path)) {
                    await upsertVideo(pathStr, dir.id);
                    win?.webContents.send('video-added', pathStr);
                    break;
                }
            }
        },
        async (pathStr) => {
            await removeVideo(pathStr);
            win?.webContents.send('video-removed', pathStr);
        }
    );

    setupIpc(watcher);

    // Re-watch existing directories
    const directories = await prisma.directory.findMany();
    for (const dir of directories) {
        watcher.watchDirectory(dir.path);
    }

    // Register media protocol for video playback
    // Register media protocol for video playback
    protocol.registerFileProtocol('media', (request, callback) => {
        const url = request.url.replace(/^media:\/*/, '');
        let decodedUrl = decodeURIComponent(url);

        // Handle Windows drive letters (e.g., "c/Users/..." -> "C:/Users/...")
        if (process.platform === 'win32' && /^[a-zA-Z]\//.test(decodedUrl)) {
            decodedUrl = decodedUrl.charAt(0) + ':' + decodedUrl.slice(1);
        }

        console.log('[Media] Serving (FileProtocol):', request.url, '->', decodedUrl);
        callback({ path: decodedUrl });
    });

    // Window Controls
    ipcMain.on('minimize-window', () => win?.minimize())
    ipcMain.on('maximize-window', () => {
        if (win?.isMaximized()) win.unmaximize()
        else win?.maximize()
    })
    ipcMain.on('close-window', () => win?.close())

    console.log('[Main] App Ready - Media Protocol Registered')
    createWindow();
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
        win = null
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})
