import fs from 'node:fs';
import path from 'node:path';

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v']);

export function isVideoFile(filePath: string): boolean {
    return VIDEO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export async function scanDirectory(dirPath: string): Promise<string[]> {
    const videoFiles: string[] = [];

    async function walk(currentPath: string) {
        try {
            const entries = await fs.promises.readdir(currentPath, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(currentPath, entry.name);
                if (entry.isDirectory()) {
                    await walk(fullPath);
                } else if (entry.isFile() && isVideoFile(fullPath)) {
                    videoFiles.push(fullPath);
                }
            }
        } catch (error) {
            console.error(`Error scanning directory ${currentPath}:`, error);
        }
    }

    await walk(dirPath);
    return videoFiles;
}
