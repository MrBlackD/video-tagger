export interface Video {
    id: string;
    path: string;
    name: string;
    size: number;
    duration?: number;
    thumbnailPath?: string;
    isNew: boolean;
    createdAt: string;
    tags: Tag[];
    directory: Directory;
}

export interface Tag {
    id: string;
    name: string;
    color: string;
    _count?: { videos: number };
}

export interface Directory {
    id: string;
    path: string;
    _count?: {
        videos: number;
    };
}

export interface IElectronAPI {
    selectDirectory: () => Promise<Directory | null>;
    getDirectories: () => Promise<Directory[]>;
    removeDirectory: (id: string) => Promise<void>;
    getSubdirectories: (dirPath: string) => Promise<{ path: string; count: number }[]>;
    getVideos: (filters?: { search?: string; tagIds?: string[]; directoryId?: string; directoryPath?: string }) => Promise<Video[]>;
    openVideo: (filePath: string) => Promise<void>;
    getThumbnail: (filePath: string) => Promise<string | null>;
    getAllTags: () => Promise<Tag[]>;
    getTotalVideos: () => Promise<number>;
    clearAllData: () => Promise<boolean>;
    onThumbnailReady: (callback: (data: { videoId: string; thumbnailPath: string }) => void) => () => void;
    createTag: (name: string, color?: string) => Promise<Tag>;
    updateTagColor: (tagId: string, color: string) => Promise<Tag>;
    addTagToVideo: (videoId: string, tagId: string) => Promise<void>;
    removeTagFromVideo: (videoId: string, tagId: string) => Promise<void>;
    deleteTag: (tagId: string) => Promise<void>;
    markAsRead: (videoId: string) => Promise<void>;
    minimize: () => void;
    maximize: () => void;
    close: () => void;
}

declare global {
    interface Window {
        electronAPI: IElectronAPI;
    }
}
