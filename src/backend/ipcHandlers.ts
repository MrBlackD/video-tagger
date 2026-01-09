import { ipcMain, shell, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import prisma from './db';
import { addWatchedDirectory, upsertVideo, removeVideo } from './videoService';
import { getAllTags, createTag, addTagToVideo, removeTagFromVideo, deleteTag, updateTagColor } from './tagService';
import { generateThumbnail } from './thumbnailService';
import { FolderWatcher } from './watcher';

export function setupIpc(watcher: FolderWatcher) {
    // Directory Management
    ipcMain.handle('select-directory', async () => {
        console.log('[IPC] select-directory called');
        const result = await dialog.showOpenDialog({
            properties: ['openDirectory'],
        });
        if (result.canceled) {
            console.log('[IPC] select-directory canceled');
            return null;
        }
        const dirPath = result.filePaths[0];
        console.log('[IPC] selected path:', dirPath);
        const directory = await addWatchedDirectory(dirPath);
        console.log('[IPC] directory added to DB:', directory.id);
        watcher.watchDirectory(dirPath);
        return directory;
    });

    ipcMain.handle('remove-directory', async (_, id: string) => {
        console.log('[IPC] remove-directory called:', id);
        const directory = await prisma.directory.findUnique({ where: { id } });
        if (directory) {
            watcher.unwatchDirectory(directory.path);
            await prisma.video.deleteMany({ where: { directoryId: id } }); // Cleanup videos
            await prisma.directory.delete({ where: { id } });
            console.log('[IPC] directory removed:', id);
        }
    });

    ipcMain.handle('get-directories', async () => {
        // Return directories with direct video count for now
        return await prisma.directory.findMany({
            include: {
                _count: {
                    select: { videos: true }
                }
            }
        });
    });

    // Video Management
    ipcMain.handle('get-videos', async (_, filters?: { tagIds?: string[], search?: string, directoryPath?: string }) => {
        const where: any = {};
        if (filters?.tagIds && filters.tagIds.length > 0) {
            where.tags = { some: { id: { in: filters.tagIds } } };
        }
        if (filters?.search) {
            where.OR = [
                { name: { contains: filters.search } },
                { path: { contains: filters.search } },
            ];
        }
        if (filters?.directoryPath) {
            where.directory = { path: filters.directoryPath };
        }
        return await prisma.video.findMany({
            where,
            include: { tags: true, directory: true },
            orderBy: { createdAt: 'desc' },
        });
    });

    ipcMain.handle('get-subdirectories', async (_, dirPath: string) => {
        const subdirs = await fs.promises.readdir(dirPath, { withFileTypes: true });
        const result = [];
        for (const entry of subdirs) {
            if (entry.isDirectory()) {
                const fullPath = path.join(dirPath, entry.name);
                const count = await prisma.video.count({
                    where: { path: { startsWith: fullPath } }
                });
                result.push({ path: fullPath, count });
            }
        }
        return result;
    });

    ipcMain.handle('get-total-videos', async () => {
        return await prisma.video.count();
    });

    ipcMain.handle('open-video', async (_, filePath: string) => {
        await shell.openPath(filePath);
    });

    ipcMain.handle('get-thumbnail', async (_, filePath: string) => {
        try {
            return await generateThumbnail(filePath);
        } catch {
            return null;
        }
    });

    // Tag Management
    ipcMain.handle('get-all-tags', async () => await getAllTags());
    ipcMain.handle('create-tag', async (_, name: string, color?: string) => await createTag(name, color));
    ipcMain.handle('add-tag-to-video', async (_, videoId: string, tagId: string) => await addTagToVideo(videoId, tagId));
    ipcMain.handle('remove-tag-from-video', async (_, videoId: string, tagId: string) => await removeTagFromVideo(videoId, tagId));
    ipcMain.handle('delete-tag', async (_, tagId: string) => await deleteTag(tagId));
    ipcMain.handle('update-tag-color', async (_, tagId: string, color: string) => await updateTagColor(tagId, color));

    ipcMain.handle('clear-all-data', async () => {
        try {
            await prisma.video.deleteMany();
            await prisma.tag.deleteMany();
            await prisma.directory.deleteMany();
            // Optionally clear thumbnails too, but might be overkill for now
            return true;
        } catch (error) {
            console.error('Failed to clear data:', error);
            return false;
        }
    });

    ipcMain.handle('mark-as-read', async (_, videoId: string) => {
        return await prisma.video.update({
            where: { id: videoId },
            data: { isNew: false }
        });
    });
}
