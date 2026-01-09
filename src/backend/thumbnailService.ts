import ffmpeg from 'fluent-ffmpeg';
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';

const THUMBNAIL_DIR = path.join(app.getPath('userData'), 'thumbnails');

if (!fs.existsSync(THUMBNAIL_DIR)) {
    fs.mkdirSync(THUMBNAIL_DIR, { recursive: true });
}

export async function generateThumbnail(videoPath: string): Promise<string> {
    const fileName = path.basename(videoPath, path.extname(videoPath)) + '.jpg';
    const outputPath = path.join(THUMBNAIL_DIR, fileName);

    if (fs.existsSync(outputPath)) {
        console.log('[Thumbnail] Exists:', outputPath);
        return outputPath;
    }

    console.log('[Thumbnail] Generating:', videoPath, '->', outputPath);

    return new Promise((resolve, reject) => {
        ffmpeg(videoPath)
            .screenshots({
                timestamps: ['10%'],
                filename: fileName,
                folder: THUMBNAIL_DIR,
                size: '320x180',
            })
            .on('end', () => {
                console.log('[Thumbnail] Success:', outputPath);
                resolve(outputPath);
            })
            .on('error', (err) => {
                console.error(`[Thumbnail] Failed for ${videoPath}:`, err.message);
                if (err.message.includes('ffmpeg')) {
                    console.error('[Thumbnail] FFmpeg might be missing. Ensure ffmpeg is in PATH.');
                }
                reject(err);
            });
    });
}
