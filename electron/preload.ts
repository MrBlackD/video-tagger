import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
    selectDirectory: () => ipcRenderer.invoke('select-directory'),
    removeDirectory: (id: string) => ipcRenderer.invoke('remove-directory', id),
    getDirectories: () => ipcRenderer.invoke('get-directories'),
    getSubdirectories: (dirPath: string) => ipcRenderer.invoke('get-subdirectories', dirPath),
    getVideos: (filters?: any) => ipcRenderer.invoke('get-videos', filters),
    openVideo: (filePath: string) => ipcRenderer.invoke('open-video', filePath),
    getThumbnail: (filePath: string) => ipcRenderer.invoke('get-thumbnail', filePath),
    getAllTags: () => ipcRenderer.invoke('get-all-tags'),
    createTag: (name: string, color?: string) => ipcRenderer.invoke('create-tag', name, color),
    updateTagColor: (tagId: string, color: string) => ipcRenderer.invoke('update-tag-color', tagId, color),
    addTagToVideo: (videoId: string, tagId: string) => ipcRenderer.invoke('add-tag-to-video', videoId, tagId),
    removeTagFromVideo: (videoId: string, tagId: string) => ipcRenderer.invoke('remove-tag-from-video', videoId, tagId),
    deleteTag: (tagId: string) => ipcRenderer.invoke('delete-tag', tagId),
    markAsRead: (videoId: string) => ipcRenderer.invoke('mark-as-read', videoId),
    clearAllData: () => ipcRenderer.invoke('clear-all-data'),
    // Window Controls
    minimize: () => ipcRenderer.send('minimize-window'),
    maximize: () => ipcRenderer.send('maximize-window'),
    close: () => ipcRenderer.send('close-window'),
    getTotalVideos: () => ipcRenderer.invoke('get-total-videos'),
    onThumbnailReady: (callback: (data: any) => void) => {
        const subscription = (_event: any, data: any) => callback(data);
        ipcRenderer.on('thumbnail-ready', subscription);
        return () => ipcRenderer.removeListener('thumbnail-ready', subscription);
    },
})
