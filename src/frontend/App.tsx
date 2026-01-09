import React, { useState, useEffect } from 'react';
import { LayoutGrid, Tag as TagIcon, List, Play, X, Maximize2, Minimize2, Minus, ChevronRight, ChevronDown, ExternalLink, Share, Loader2 } from 'lucide-react';
import './index.css';
import type { Video, Tag, Directory } from './types';

const RANDOM_COLORS = [
  '#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb7185',
  '#fb923c', '#facc15', '#4ade80', '#2dd4bf', '#a78bfa'
];

const getContrastColor = (hexcolor: string) => {
  if (!hexcolor) return '#ffffff';
  const r = parseInt(hexcolor.slice(1, 3), 16);
  const g = parseInt(hexcolor.slice(3, 5), 16);
  const b = parseInt(hexcolor.slice(5, 7), 16);
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
  return (yiq >= 128) ? '#000000' : '#ffffff';
};

interface TagPickerProps {
  allTags: Tag[];
  videoTags: Tag[];
  onAdd: (tagId: string) => void;
  onCreate: (name: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

function TagPicker({ allTags, videoTags, onAdd, onCreate, isOpen, setIsOpen }: TagPickerProps) {
  const [search, setSearch] = useState('');

  const filtered = allTags.filter(t =>
    !videoTags.find(vt => vt.id === t.id) &&
    t.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && search.trim()) {
      const existing = allTags.find(t => t.name.toLowerCase() === search.toLowerCase());
      if (existing) {
        if (!videoTags.find(vt => vt.id === existing.id)) {
          onAdd(existing.id);
        }
      } else {
        onCreate(search.trim());
      }
      setSearch('');
      setIsOpen(false);
    }
    if (e.key === 'Escape') setIsOpen(false);
  };

  return (
    <div className="tag-picker" onClick={e => e.stopPropagation()}>
      <button
        className="tag plus-btn"
        onClick={() => setIsOpen(!isOpen)}
        title="Add tag"
      >
        +
      </button>

      {isOpen && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 999998 }}
            onClick={() => setIsOpen(false)}
          />
          <div className="tag-picker-dropdown">
            <input
              autoFocus
              className="tag-picker-input"
              style={{ width: 'calc(100% - 16px)', margin: '8px' }}
              placeholder="Search or [Enter] to create..."
              value={search}
              onKeyDown={handleKeyDown}
              onChange={e => setSearch(e.target.value)}
              onClick={e => e.stopPropagation()}
            />

            <div className="tag-options-list">
              {filtered.map(tag => (
                <div key={tag.id} className="tag-option" onClick={() => { onAdd(tag.id); setIsOpen(false); setSearch(''); }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: tag.color || 'var(--accent-color)' }} />
                  {tag.name}
                </div>
              ))}

              {search && !allTags.find(t => t.name.toLowerCase() === search.toLowerCase()) && (
                <div className="tag-option tag-create-option" onClick={() => { onCreate(search); setIsOpen(false); setSearch(''); }}>
                  Create "{search}"
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function App() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [directories, setDirectories] = useState<Directory[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [scanning, setScanning] = useState(false);

  // Filtering & Search
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedDirPath, setSelectedDirPath] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // UI State
  const [gridSize, setGridSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [maximized, setMaximized] = useState(false);
  const [totalVideosState, setTotalVideosState] = useState(0);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activePickerId, setActivePickerId] = useState<string | null>(null);

  // Folder Expansion State
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [subfolders, setSubfolders] = useState<Record<string, { path: string; count: number }[]>>({});

  useEffect(() => {
    if (!window.electronAPI) return;
    loadInitialData();

    // Listen for background thumbnails
    const unsubscribe = window.electronAPI.onThumbnailReady(({ videoId, thumbnailPath }: any) => {
      setVideos(prev => prev.map(v => v.id === videoId ? { ...v, thumbnailPath } : v));
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [selectedTagIds, search, selectedDirPath]);

  const formatDuration = (seconds?: number | null) => {
    if (seconds === null || seconds === undefined) return null;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const loadInitialData = async () => {
    try {
      const [allTags, count, dirs, vids] = await Promise.all([
        window.electronAPI.getAllTags(),
        window.electronAPI.getTotalVideos(),
        window.electronAPI.getDirectories(),
        window.electronAPI.getVideos({
          search,
          tagIds: selectedTagIds,
          directoryPath: selectedDirPath || undefined
        })
      ]);

      setTags(allTags);
      setTotalVideosState(count);
      setDirectories(dirs);
      setVideos(vids);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setTimeout(() => setIsLoading(false), 300);
    }
  };

  const toggleTagFilter = (tagId: string) => {
    setSelectedTagIds(prev => prev.includes(tagId) ? prev.filter(id => id !== tagId) : [...prev, tagId]);
  };

  const addTagToVideo = async (videoId: string, tagId: string) => {
    await window.electronAPI.addTagToVideo(videoId, tagId);
    loadInitialData();
  };

  const createAndAddTag = async (videoId: string, name: string) => {
    const randomColor = RANDOM_COLORS[Math.floor(Math.random() * RANDOM_COLORS.length)];
    const newTag = await window.electronAPI.createTag(name, randomColor);
    await window.electronAPI.addTagToVideo(videoId, newTag.id);
    loadInitialData();
  };

  const updateTagColor = async (tagId: string) => {
    const randomColor = RANDOM_COLORS[Math.floor(Math.random() * RANDOM_COLORS.length)];
    await window.electronAPI.updateTagColor(tagId, randomColor);
    loadInitialData();
  };

  const deleteTag = async (tagId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this tag globally? It will be removed from all videos.')) {
      await window.electronAPI.deleteTag(tagId);
      loadInitialData();
    }
  };

  const removeTagFromVideo = async (videoId: string, tagId: string) => {
    await window.electronAPI.removeTagFromVideo(videoId, tagId);
    loadInitialData();
  };

  const addDirectory = async () => {
    // 1. Show UI indicator IMMEDIATELY (before any async work) - wait, we can't show it before selecting
    // Actually, we can't know if they will cancel.
    // Ideally: selectDirectory returns. If successful, setScanning(true) immediately.

    // Trigger the dialog
    const dir = await window.electronAPI.selectDirectory();

    if (dir) {
      // Force UI update before starting heavy load
      setScanning(true);

      // Use requestAnimationFrame or setTimeout to allow React to render the loading state
      // before blocking on the network request (though fetch shouldn't block main thread)
      setTimeout(async () => {
        try {
          await loadInitialData();
        } finally {
          setScanning(false);
        }
      }, 0);
    }
  };

  const toggleFolderExpand = async (dirPath: string, e: React.MouseEvent) => {
    e.stopPropagation();

    const newExpanded = new Set(expandedPaths);
    if (newExpanded.has(dirPath)) {
      newExpanded.delete(dirPath);
    } else {
      newExpanded.add(dirPath);
      if (!subfolders[dirPath]) {
        const subs = await window.electronAPI.getSubdirectories(dirPath);
        setSubfolders(prev => ({ ...prev, [dirPath]: subs }));
      }
    }
    setExpandedPaths(newExpanded);
  };

  const clearData = async () => {
    if (window.confirm('Are you sure? This will delete ALL videos, tags, and thumbnails from the application. This cannot be undone.')) {
      const success = await window.electronAPI.clearAllData();
      if (success) {
        setSelectedDirPath(null);
        setSelectedTagIds([]);
        setExpandedPaths(new Set());
        setSubfolders({});
        loadInitialData();
      }
    }
  };

  const openVideo = (video: Video) => {
    window.electronAPI.openVideo(video.path);
    if (video.isNew) {
      window.electronAPI.markAsRead(video.id);
      loadInitialData();
    }
  };

  if (!window.electronAPI) return <div style={{ color: 'white', padding: 20 }}>Error: IPC not available</div>;

  const currentCount = videos.length;

  return (
    <>
      <div className="title-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Play size={14} color="var(--accent-color)" />
            <span style={{ fontWeight: 600 }}>Video Tagger</span>
          </div>
          {scanning && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)', fontSize: '0.7rem' }}>
              <div className="spinner" />
              Scanning...
            </div>
          )}
        </div>
        <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          DB Total: {totalVideosState} | Showing: {currentCount}
        </div>
        <div className="window-controls">
          <div className="control-btn" onClick={() => window.electronAPI.minimize()}><Minus size={14} /></div>
          <div className="control-btn" onClick={() => { window.electronAPI.maximize(); setMaximized(!maximized); }}>{maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</div>
          <div className="control-btn close" onClick={() => window.electronAPI.close()}><X size={14} /></div>
        </div>
      </div>
      <div className="app-container" onClick={() => setActivePickerId(null)}>
        <aside className="sidebar">
          <h2 style={{ marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '0.8rem', fontSize: '1.2rem' }}>
            <LayoutGrid size={24} color="var(--accent-color)" />
            Library
          </h2>

          <div style={{ marginBottom: '2.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Folders</p>
              <button onClick={addDirectory} style={{ background: 'none', color: 'var(--accent-color)', padding: 0, fontSize: '0.75rem' }}>+ Add</button>
            </div>

            <div className="directory-list" style={{ marginBottom: '1rem' }}>
              {directories.map(dir => (
                <div key={dir.id}>
                  <div
                    onClick={() => setSelectedDirPath(selectedDirPath === dir.path ? null : dir.path)}
                    className={`directory-item ${selectedDirPath === dir.path ? 'active' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flex: 1 }}>
                      <button
                        className="expand-btn"
                        onClick={(e) => toggleFolderExpand(dir.path, e)}
                      >
                        {expandedPaths.has(dir.path) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', overflow: 'hidden' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
                          {dir.path.split(/[\\/]/).pop()}
                        </span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>{dir._count?.videos || 0} videos</span>
                      </div>
                    </div>

                    <button
                      className="delete-btn"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (window.confirm('Remove from library?')) {
                          await window.electronAPI.removeDirectory(dir.id);
                          loadInitialData();
                        }
                      }}
                    >
                      ×
                    </button>
                  </div>

                  {/* Subfolders */}
                  {expandedPaths.has(dir.path) && subfolders[dir.path] && (
                    <div className="subfolder-tree">
                      {subfolders[dir.path].map(sub => (
                        <div
                          key={sub.path}
                          className={`subfolder-item ${selectedDirPath === sub.path ? 'active' : ''}`}
                          onClick={() => setSelectedDirPath(selectedDirPath === sub.path ? null : sub.path)}
                        >
                          <span className="subfolder-name">
                            {sub.path.split(/[\\/]/).pop()}
                          </span>
                          <span className="subfolder-count">{sub.count}</span>
                        </div>
                      ))}
                      {subfolders[dir.path].length === 0 && (
                        <div style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem', color: 'rgba(255,255,255,0.2)', fontStyle: 'italic' }}>
                          No subfolders
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Filter by Tags</p>
              {selectedTagIds.length > 0 && (
                <button onClick={() => setSelectedTagIds([])} style={{ fontSize: '0.7rem', background: 'none', color: 'var(--accent-color)', padding: 0 }}>Clear</button>
              )}
            </div>
            <div className="sidebar-tag-list">
              {tags.map(tag => (
                <div
                  key={tag.id}
                  className={`sidebar-tag-item ${selectedTagIds.includes(tag.id) ? 'active' : ''}`}
                  onClick={() => toggleTagFilter(tag.id)}
                  style={{
                    '--tag-color': tag.color || '#38bdf8',
                  } as any}
                >
                  <div className="sidebar-tag-content">
                    <div
                      onClick={(e) => { e.stopPropagation(); updateTagColor(tag.id); }}
                      className="tag-color-dot"
                      style={{
                        background: tag.color || '#38bdf8',
                        boxShadow: `0 0 10px ${tag.color}44`
                      }}
                      title="Change Color"
                    />
                    <span className="sidebar-tag-name">{tag.name}</span>
                  </div>
                  <div className="sidebar-tag-actions">
                    <span className="sidebar-tag-count">{tag._count?.videos || 0}</span>
                    <button
                      className="sidebar-tag-delete"
                      onClick={(e) => deleteTag(tag.id, e)}
                      title="Delete Tag Globally"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
              {tags.length === 0 && <p style={{ color: '#555', fontSize: '0.8rem', padding: '0 8px' }}>No tags yet</p>}
            </div>
          </div>

          <div style={{ marginTop: 'auto', padding: '1rem 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <button
              onClick={clearData}
              style={{
                width: '100%',
                padding: '0.8rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.05)',
                color: '#ef4444',
                border: '1px solid rgba(239, 68, 68, 0.1)',
                fontSize: '0.8rem',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              className="clear-data-btn"
            >
              Reset Application Data
            </button>
          </div>
        </aside>

        <main className="main-content">
          <div className="search-bar" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <input
              style={{ flex: 1 }}
              type="text"
              placeholder="Search by name or path..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div style={{ display: 'flex', gap: '0.5rem', background: 'rgba(255,255,255,0.05)', padding: '4px', borderRadius: '8px' }}>
              {(['sm', 'md', 'lg'] as const).map(size => (
                <button
                  key={size}
                  onClick={() => setGridSize(size)}
                  style={{
                    padding: '4px 12px',
                    fontSize: '0.7rem',
                    background: gridSize === size ? 'var(--accent-color)' : 'transparent',
                    color: gridSize === size ? '#0f172a' : 'white',
                    borderRadius: '6px'
                  }}
                >
                  {size.toUpperCase()}
                </button>
              ))}
            </div>
            {scanning && (
              <div className="scanning-indicator">
                <Loader2 className="spinner" size={14} />
                <span>Scanning folders...</span>
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="loading-screen">
              <div className="loader-content">
                <Loader2 className="spinner" size={48} />
                <p>Curating your library...</p>
              </div>
            </div>
          ) : (
            <div className={`video-grid grid-${gridSize}`}>
              {videos.map(video => {
                // Normalize path for URL
                // The previous thumbSrc variable and conditional rendering for Play icon are removed.
                // The image source is now directly constructed within the img tag.

                return (
                  <div
                    key={video.id}
                    className={`video-card ${activePickerId === video.id ? 'picker-open' : ''}`}
                    onClick={() => setPlayingVideo(video)}
                  >
                    {video.isNew && <div className="new-badge">New</div>}
                    <div className="video-thumbnail">
                      {/* Fixed: Null check for thumbnailPath to prevent crash */}
                      {video.thumbnailPath ? (
                        <img
                          src={`media:///${video.thumbnailPath.replace(/\\/g, '/')}`}
                          className="thumbnail-img"
                          alt=""
                          onError={(e) => console.error('Img load failed:', e.currentTarget.src, video.thumbnailPath)}
                        />
                      ) : (
                        <div className="thumbnail-placeholder">
                          <Play size={32} opacity={0.2} />
                        </div>
                      )}
                      {video.duration && (
                        <div className="duration-badge">{formatDuration(video.duration)}</div>
                      )}
                    </div>
                    <div className="video-info">
                      <div className="video-name">{video.name}</div>
                      <div className="video-meta">
                        <span>{(Number(video.size) / (1024 * 1024)).toFixed(1)} MB</span>
                        <span>•</span>
                        <span>{new Date(video.createdAt).toLocaleDateString()}</span>
                      </div>

                      <div className="tag-list">
                        {video.tags.map(t => (
                          <span
                            key={t.id}
                            className="premium-tag"
                            onClick={(e) => { e.stopPropagation(); toggleTagFilter(t.id); }}
                            style={{
                              background: `${t.color}22`,
                              color: t.color,
                              borderColor: `${t.color}44`
                            }}
                          >
                            {t.name}
                            <span
                              className="tag-remove"
                              onClick={(e) => { e.stopPropagation(); removeTagFromVideo(video.id, t.id); }}
                            >×</span>
                          </span>
                        ))}

                        <div className={`tag-picker-container ${video.tags.length > 0 ? 'has-tags' : ''}`}>
                          <TagPicker
                            allTags={tags}
                            videoTags={video.tags}
                            onAdd={(tagId) => addTagToVideo(video.id, tagId)}
                            onCreate={(name) => createAndAddTag(video.id, name)}
                            isOpen={activePickerId === video.id}
                            setIsOpen={(open) => setActivePickerId(open ? video.id : null)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {playingVideo && (
        <div className="video-overlay" onClick={() => setPlayingVideo(null)}>
          <div className="video-player-container" onClick={e => e.stopPropagation()}>
            <div className="player-header">
              <div className="player-header-left">
                <Play size={16} color="var(--accent-color)" />
                <span className="player-title">{playingVideo.name}</span>
              </div>
              <div className="player-header-actions">
                <button
                  className="player-control-btn system-btn"
                  onClick={() => openVideo(playingVideo)}
                  title="Open in System Player"
                >
                  <Share size={18} />
                  <span>External Player</span>
                </button>
                <div className="player-divider" />
                <button
                  className="player-control-btn close-btn"
                  onClick={() => setPlayingVideo(null)}
                >
                  <X size={24} />
                </button>
              </div>
            </div>
            <div className="player-body">
              <video
                autoPlay
                controls
                className="player-video"
                src={`media:///${playingVideo.path.replace(/\\/g, '/')}`}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
