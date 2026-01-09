const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const { pathToFileURL, fileURLToPath } = require('url')
const fs = require('fs')
const chokidar = require('chokidar')
const ffmpeg = require('fluent-ffmpeg')
const ffmpegPath = require('ffmpeg-static')
const ffprobePath = require('ffprobe-static').path

ffmpeg.setFfmpegPath(ffmpegPath)
ffmpeg.setFfprobePath(ffprobePath)

const isDev = !app.isPackaged;
const dbPath = isDev
    ? path.resolve(process.cwd(), 'dev.db')
    : path.resolve(app.getPath('userData'), 'database.db');

const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient({
    datasources: {
        db: {
            url: `file:${dbPath}`,
        },
    },
})

const THUMBNAIL_DIR = path.join(app.getPath('userData'), 'thumbnails');
if (!fs.existsSync(THUMBNAIL_DIR)) {
    fs.mkdirSync(THUMBNAIL_DIR, { recursive: true });
}

// --- Scanner Logic ---
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v']);
function isVideoFile(filePath) {
    return VIDEO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function getVideoDuration(videoPath) {
    return new Promise((resolve) => {
        ffmpeg.ffprobe(videoPath, (err, metadata) => {
            if (err) {
                console.error('ffprobe error:', err);
                resolve(null);
            } else {
                resolve(metadata.format.duration);
            }
        });
    });
}

async function scanDirectory(dirPath) {
    const videoFiles = [];
    async function walk(currentPath) {
        try {
            const entries = fs.readdirSync(currentPath, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(currentPath, entry.name);
                if (entry.isDirectory()) {
                    await walk(fullPath);
                } else if (entry.isFile() && isVideoFile(fullPath)) {
                    videoFiles.push(fullPath);
                }
            }
        } catch (error) { }
    }
    await walk(dirPath);
    return videoFiles;
}

// --- IPC ---
let win;
function createWindow() {
    win = new BrowserWindow({
        width: 1200, height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
        titleBarStyle: 'hidden',
        backgroundColor: '#0f172a',
    })
    if (process.env.VITE_DEV_SERVER_URL) {
        win.loadURL(process.env.VITE_DEV_SERVER_URL)
    } else if (isDev) {
        win.loadURL('http://localhost:5175')
    } else {
        win.loadFile(path.join(__dirname, '../dist/index.html'))
    }
    if (isDev) {
        win.webContents.openDevTools();
    }
}

const { protocol, net } = require('electron');

// Register privileged scheme BEFORE app is ready
protocol.registerSchemesAsPrivileged([
    { scheme: 'media', privileges: { secure: true, supportFetchAPI: true, standard: true, bypassCSP: true } }
]);

app.whenReady().then(() => {
    // Register media protocol to serve local files securely
    protocol.handle('media', async (request) => {
        const rawUrl = request.url;
        // console.log(`[Media] Request: ${rawUrl}`);

        try {
            // 1. Strip 'media:' and leading slashes (supports media:// and media:///)
            let filePath = rawUrl.replace(/^media:\/*/, '');

            // 2. Decode URL entities
            filePath = decodeURIComponent(filePath);

            // 3. Windows Path Correction
            if (process.platform === 'win32') {
                // Remove leading slash if present (e.g. "/C:/Users" -> "C:/Users")
                if (filePath.startsWith('/')) {
                    filePath = filePath.slice(1);
                }

                // Add missing colon after drive letter if needed (e.g. "c/Users" -> "c:/Users")
                // This matches a single letter at start, followed by a slash (and NOT a colon)
                if (/^[a-zA-Z]\//.test(filePath)) {
                    filePath = filePath.charAt(0) + ':' + filePath.slice(1);
                }
            }

            // 4. Convert to file URL
            // Ensure we have an absolute path before converting, though at this point it should be absolute-ish
            const fileUrl = pathToFileURL(filePath).href;

            // console.log(`[Media] Final File URL: ${fileUrl}`);

            return net.fetch(fileUrl, {
                bypassCustomProtocolHandlers: true,
                headers: request.headers
            });
        } catch (error) {
            console.error('[Media] Error serving file:', rawUrl, error);
            return new Response('Not Found', { status: 404 });
        }
    });

    async function generateThumbnail(videoPath) {
        // console.log(`[Thumbnail] Generating for: ${videoPath}`);
        const fileName = path.basename(videoPath, path.extname(videoPath)) + '.jpg';
        const outputPath = path.join(THUMBNAIL_DIR, fileName);
        if (fs.existsSync(outputPath)) {
            // console.log('Thumbnail exists:', outputPath);
            return outputPath;
        }

        console.log('Generating thumbnail for:', videoPath);
        return new Promise((resolve) => {
            ffmpeg(videoPath)
                // Increased resolution for better quality
                .screenshots({ timestamps: ['10%'], filename: fileName, folder: THUMBNAIL_DIR, size: '854x480' })
                .on('end', () => {
                    console.log('Thumbnail generated:', outputPath);
                    resolve(outputPath)
                })
                .on('error', (err) => {
                    console.error('Thumbnail generation failed for:', videoPath, err);
                    resolve(null);
                });
        });
    }

    ipcMain.handle('get-videos', async (_, filters) => {
        const where = {};
        if (filters?.search) {
            where.OR = [
                { name: { contains: filters.search } },
                { path: { contains: filters.search } }
            ];
        }
        if (filters?.tagIds && filters.tagIds.length > 0) {
            where.tags = {
                some: {
                    id: { in: filters.tagIds }
                }
            };
        }
        if (filters?.directoryId) {
            // Fetch directory path first to do path-based filtering
            const dir = await prisma.directory.findUnique({ where: { id: filters.directoryId } });
            if (dir) {
                where.path = { startsWith: dir.path };
            }
        }
        if (filters?.directoryPath) {
            where.path = { startsWith: filters.directoryPath };
        }
        return await prisma.video.findMany({
            where,
            include: { tags: true },
            orderBy: { createdAt: 'desc' }
        });
    });

    ipcMain.handle('get-all-tags', async () => {
        return await prisma.tag.findMany({
            include: {
                _count: {
                    select: { videos: true }
                }
            }
        });
    });

    ipcMain.handle('get-total-videos', () => prisma.video.count());

    ipcMain.handle('get-directories', async () => {
        const dirs = await prisma.directory.findMany();

        // Manual count for accurate path-based counts (Prisma relation count interacts poorly with nested overlap)
        const dirsWithCounts = await Promise.all(dirs.map(async (d) => {
            const count = await prisma.video.count({
                where: {
                    path: { startsWith: d.path }
                }
            });
            return {
                ...d,
                _count: { videos: count }
            };
        }));

        return dirsWithCounts;
    });

    ipcMain.handle('select-directory', async () => {
        const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
        if (result.canceled) return null;
        const dirPath = result.filePaths[0];

        // Save Directory
        const directory = await prisma.directory.upsert({
            where: { path: dirPath },
            update: {},
            create: { path: dirPath }
        });

        // Scan & Add Videos (Fast)
        const videoFiles = await scanDirectory(dirPath);
        const videosToProcess = [];

        for (const f of videoFiles) {
            const stats = fs.statSync(f);
            const duration = await getVideoDuration(f);
            const video = await prisma.video.upsert({
                where: { path: f },
                update: { size: BigInt(stats.size), duration },
                create: {
                    path: f,
                    name: path.basename(f),
                    size: BigInt(stats.size),
                    duration,
                    directoryId: directory.id,
                    isNew: true
                }
            });

            // Only generate thumbnail if missing
            if (!video.thumbnailPath) {
                videosToProcess.push({ id: video.id, path: f });
            }
        }

        // Background Thumbnailing
        (async () => {
            for (const v of videosToProcess) {
                try {
                    const thumb = await generateThumbnail(v.path);
                    if (thumb) {
                        await prisma.video.update({
                            where: { id: v.id },
                            data: { thumbnailPath: thumb }
                        });
                        if (win) win.webContents.send('thumbnail-ready', { videoId: v.id, thumbnailPath: thumb });
                    }
                } catch (e) {
                    console.error('Background thumbnail error:', e);
                }
            }
        })();

        return directory;
    });

    ipcMain.handle('remove-directory', async (_, id) => {
        // Must delete videos first due to foreign key constraints
        await prisma.video.deleteMany({ where: { directoryId: id } });
        return await prisma.directory.delete({ where: { id } });
    });

    // Window Controls
    ipcMain.on('window-minimize', () => win.minimize());
    ipcMain.on('window-maximize', () => {
        if (win.isMaximized()) win.unmaximize();
        else win.maximize();
    });
    ipcMain.on('window-close', () => win.close());

    // Tags
    ipcMain.handle('create-tag', (_, name, color) => prisma.tag.create({ data: { name, color } }));
    ipcMain.handle('update-tag-color', (_, id, color) => prisma.tag.update({ where: { id }, data: { color } }));
    ipcMain.handle('delete-tag', (_, id) => prisma.tag.delete({ where: { id } }));
    ipcMain.handle('add-tag-to-video', (_, videoId, tagId) => prisma.video.update({ where: { id: videoId }, data: { tags: { connect: { id: tagId } } } }));
    ipcMain.handle('remove-tag-from-video', (_, videoId, tagId) => prisma.video.update({ where: { id: videoId }, data: { tags: { disconnect: { id: tagId } } } }));

    ipcMain.handle('open-video', (_, p) => shell.openPath(p));
    ipcMain.handle('mark-as-read', (_, id) => prisma.video.update({ where: { id }, data: { isNew: false } }));

    ipcMain.handle('get-subdirectories', async (_, dirPath) => {
        try {
            const dirents = await fs.promises.readdir(dirPath, { withFileTypes: true });
            const subdirs = dirents
                .filter(dirent => dirent.isDirectory() && !dirent.name.startsWith('.'))
                .map(dirent => path.join(dirPath, dirent.name));

            // Get counts for each
            return await Promise.all(subdirs.map(async (p) => {
                const count = await prisma.video.count({
                    where: { path: { startsWith: p } }
                });
                return { path: p, count };
            }));
        } catch (error) {
            console.error('Error reading subdirectories:', error);
            return [];
        }
    });

    ipcMain.handle('clear-all-data', async () => {
        try {
            // Delete all records in order
            await prisma.video.deleteMany();
            await prisma.directory.deleteMany();
            await prisma.tag.deleteMany();

            // Clear Thumbnails
            const thumbPath = path.join(app.getPath('userData'), 'thumbnails');
            if (fs.existsSync(thumbPath)) {
                const files = await fs.promises.readdir(thumbPath);
                for (const file of files) {
                    await fs.promises.unlink(path.join(thumbPath, file));
                }
            }
            return true;
        } catch (err) {
            console.error('Failed to clear data:', err);
            return false;
        }
    });

    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
