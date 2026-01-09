import prisma from './db';
import { scanDirectory } from './scanner';
import { generateThumbnail } from './thumbnailService';
import fs from 'node:fs';

export async function addWatchedDirectory(dirPath: string) {
    console.log('[VideoService] adding directory:', dirPath);
    // 1. Add to DB
    const directory = await prisma.directory.upsert({
        where: { path: dirPath },
        update: {},
        create: { path: dirPath },
    });
    console.log('[VideoService] directory upserted:', directory.id);

    // 2. Initial recursive scan
    console.log('[VideoService] scanning...');
    const videoFiles = await scanDirectory(dirPath);
    console.log('[VideoService] found videos:', videoFiles.length);

    // 3. Save files to DB
    for (const filePath of videoFiles) {
        await upsertVideo(filePath, directory.id);
    }
    console.log('[VideoService] scan complete');

    return directory;
}

export async function upsertVideo(filePath: string, directoryId: string) {
    try {
        const stats = fs.statSync(filePath);
        const video = await prisma.video.upsert({
            where: { path: filePath },
            update: {
                size: BigInt(stats.size),
                isNew: false,
                directoryId: directoryId, // Ensure relation is updated
            },
            create: {
                path: filePath,
                name: filePath.split(/[\\/]/).pop() || 'Unknown',
                size: BigInt(stats.size),
                directoryId: directoryId,
                isNew: true, // Mark as new if just discovered
            },
        });

        // Trigger thumbnail generation
        generateThumbnail(filePath).then(async (thumbnailPath) => {
            await prisma.video.update({
                where: { path: filePath },
                data: { thumbnailPath }
            });
        }).catch(err => console.error('Thumbnail generation failed for:', filePath, err));

        return video;
    } catch (error) {
        console.error(`Failed to upsert video ${filePath}:`, error);
    }
}

export async function removeVideo(filePath: string) {
    try {
        await prisma.video.delete({
            where: { path: filePath },
        });
    } catch (error) {
        console.error(`Failed to delete video ${filePath}:`, error);
    }
}
