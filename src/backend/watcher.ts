import chokidar from 'chokidar';
import { isVideoFile } from './scanner';

export type FileChangeHandler = (path: string) => void;

export class FolderWatcher {
    private watchers: Map<string, chokidar.FSWatcher> = new Map();

    constructor(
        private onFileAdded: FileChangeHandler,
        private onFileDeleted: FileChangeHandler
    ) { }

    watchDirectory(dirPath: string) {
        if (this.watchers.has(dirPath)) return;

        const watcher = chokidar.watch(dirPath, {
            ignored: /(^|[\/\\])\../, // ignore dotfiles
            persistent: true,
            ignoreInitial: true, // we handle initial scan separately via Scanner
        });

        watcher
            .on('add', (filePath) => {
                if (isVideoFile(filePath)) {
                    this.onFileAdded(filePath);
                }
            })
            .on('unlink', (filePath) => {
                if (isVideoFile(filePath)) {
                    this.onFileDeleted(filePath);
                }
            });

        this.watchers.set(dirPath, watcher);
    }

    unwatchDirectory(dirPath: string) {
        const watcher = this.watchers.get(dirPath);
        if (watcher) {
            watcher.close();
            this.watchers.delete(dirPath);
        }
    }

    closeAll() {
        for (const watcher of this.watchers.values()) {
            watcher.close();
        }
        this.watchers.clear();
    }
}
