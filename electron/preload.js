const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
    selectDirectory: () => ipcRenderer.invoke('select-directory'),
    getDirectories: () => ipcRenderer.invoke('get-directories'),
    removeDirectory: (id) => ipcRenderer.invoke('remove-directory', id),
    getVideos: (filters) => ipcRenderer.invoke('get-videos', filters),
    openVideo: (filePath) => ipcRenderer.invoke('open-video', filePath),
    getThumbnail: (filePath) => ipcRenderer.invoke('get-thumbnail', filePath),
    getAllTags: () => ipcRenderer.invoke('get-all-tags'),
    createTag: (name, color) => ipcRenderer.invoke('create-tag', name, color),
    addTagToVideo: (videoId, tagId) => ipcRenderer.invoke('add-tag-to-video', videoId, tagId),
    removeTagFromVideo: (videoId, tagId) => ipcRenderer.invoke('remove-tag-from-video', videoId, tagId),
    deleteTag: (tagId) => ipcRenderer.invoke('delete-tag', tagId),
    markAsRead: (videoId) => ipcRenderer.invoke('mark-as-read', videoId),
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),
    getSubdirectories: (dirPath) => ipcRenderer.invoke('get-subdirectories', dirPath),
    getTotalVideos: () => ipcRenderer.invoke('get-total-videos'),
    clearAllData: () => ipcRenderer.invoke('clear-all-data'),
    onThumbnailReady: (callback) => {
        const listener = (_, data) => callback(data);
        ipcRenderer.on('thumbnail-ready', listener);
        return () => ipcRenderer.removeListener('thumbnail-ready', listener);
    },
    updateTagColor: (tagId, color) => ipcRenderer.invoke('update-tag-color', tagId, color),
});
