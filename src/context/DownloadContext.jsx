import React, { createContext, useContext, useState, useEffect } from 'react';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileTransfer } from '@capacitor/file-transfer';
import { Capacitor } from '@capacitor/core';

const DownloadContext = createContext();

export const DownloadProvider = ({ children }) => {
  const [downloads, setDownloads] = useState(() => {
    const saved = localStorage.getItem('flixo_downloads');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('flixo_downloads', JSON.stringify(downloads));
  }, [downloads]);

  const sanitizeArchiveUrl = (rawUrl) => {
    if (!rawUrl) return '';
    try {
      const cleaned = rawUrl
        .replace(/%C2%A0/gi, '_')
        .replace(/\u00a0/g, '_')
        .replace(/&amp;/g, '&');

      return new URL(cleaned).href;
    } catch (e) {
      return rawUrl;
    }
  };

  const resolveStorageDirectory = async () => Directory.Data;

  const withTimeout = (promise, ms, label) => {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  };

  const startDownload = async (movie) => {
    if (!movie) {
      alert('Movie data is missing.');
      return;
    }

    const existing = downloads.find((d) => d.id === movie.id);
    if (existing) return;

    const rawTargetUrl =
      movie.videoUrl ||
      movie.videoUrl_720p ||
      movie.videoUrl_1080p ||
      movie.videoUrl_480p ||
      movie.videoUrl_360p ||
      movie.videourl ||
      movie.url ||
      '';

    if (!rawTargetUrl) {
      alert('Video source URL is missing or invalid.');
      return;
    }

    const targetUrl = sanitizeArchiveUrl(rawTargetUrl);
    const isMkv = targetUrl.toLowerCase().includes('.mkv');
    const fileName = `flixo_${movie.id}.${isMkv ? 'mkv' : 'mp4'}`;

    const newDownload = {
      id: movie.id,
      title: movie.title || 'Untitled Movie',
      poster: movie.poster || movie.img || '',
      progress: 0,
      status: 'downloading',
      size: 'HD Video',
      loadedBytes: 0,
      totalBytes: 0,
      localPath: '',
      offlineUrl: '',
      directory: '',
      downloadedAt: new Date().toISOString()
    };

    setDownloads((prev) => [newDownload, ...prev]);

    if (Capacitor.isNativePlatform()) {
      let progressListener = null;
      let lockedTotalBytes = 0; // Locks total size once detected to prevent shifting
      let hasLockedTotal = false; // Explicit flag - avoids colliding with a real 700MB value
      let lastLoadedBytes = 0; // Guards against out-of-order/duplicate progress events

      try {
        const directory = await resolveStorageDirectory();
        const fileInfo = await withTimeout(
          Filesystem.getUri({ directory, path: fileName }),
          10000,
          'Filesystem.getUri'
        );

        try {
          progressListener = await FileTransfer.addListener('progress', (progress) => {
            const bytesLoaded = progress.bytes || progress.loaded || 0;
            const reportedTotal = progress.contentLength || progress.total || progress.length || 0;

            // Ignore events that report less progress than we've already shown -
            // some plugins/CDNs emit stale or per-chunk events out of order.
            if (bytesLoaded < lastLoadedBytes) {
              return;
            }
            lastLoadedBytes = bytesLoaded;

            // Lock the total exactly once. Never recompute it afterward, even if
            // a later event reports a different contentLength - that mismatch is
            // what was causing the percentage/MB display to jump backward mid-download.
            if (!hasLockedTotal) {
              if (reportedTotal > 0) {
                lockedTotalBytes = reportedTotal;
              } else if (progress.progress && progress.progress > 0 && progress.progress <= 1) {
                lockedTotalBytes = Math.round(bytesLoaded / progress.progress);
              } else if (bytesLoaded > 1024 * 1024) {
                lockedTotalBytes = Math.max(bytesLoaded * 2, 700 * 1024 * 1024);
              } else {
                lockedTotalBytes = 700 * 1024 * 1024; // Default baseline fallback (~700 MB)
              }
              hasLockedTotal = true;
            }

            const currentProgress = lockedTotalBytes > 0
              ? Math.min(Math.round((bytesLoaded / lockedTotalBytes) * 100), 99)
              : 0;

            setDownloads((prev) =>
              prev.map((d) => 
                d.id === movie.id 
                  ? { 
                      ...d, 
                      progress: currentProgress, 
                      loadedBytes: bytesLoaded, 
                      totalBytes: lockedTotalBytes 
                    } 
                  : d
              )
            );
          });
        } catch (e) {
          console.warn('Progress listener notice:', e);
        }

        await withTimeout(
          FileTransfer.downloadFile({
            url: targetUrl,
            path: fileInfo.uri,
            progress: true,
            recursive: true,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
              'Accept': '*/*'
            }
          }),
          15 * 60 * 1000,
          'FileTransfer.downloadFile'
        );

        if (progressListener) progressListener.remove();

        const properUri = fileInfo.uri.startsWith('file://') ? fileInfo.uri : `file://${fileInfo.uri}`;
        const webviewPath = Capacitor.convertFileSrc(properUri);

        setDownloads((prev) =>
          prev.map((d) =>
            d.id === movie.id
              ? {
                  ...d,
                  progress: 100,
                  status: 'completed',
                  loadedBytes: d.totalBytes || d.loadedBytes,
                  totalBytes: d.totalBytes || d.loadedBytes,
                  localPath: properUri,
                  offlineUrl: webviewPath,
                  directory
                }
              : d
          )
        );
      } catch (nativeErr) {
        console.error('Download execution error:', nativeErr);

        if (progressListener) {
          try { progressListener.remove(); } catch (e) {}
        }

        const friendlyMessage = nativeErr?.message
          ? `Unable to complete download: ${nativeErr.message}`
          : 'Unable to complete download. Please check your internet connection.';

        alert(friendlyMessage);
        setDownloads((prev) => prev.filter((d) => d.id !== movie.id));
      }
    } else {
      // Web Browser Simulation Mode
      let currentProgress = 0;
      const simulatedTotal = 45 * 1024 * 1024; // 45 MB mock size
      const interval = setInterval(() => {
        currentProgress += 20;
        const simulatedLoaded = (currentProgress / 100) * simulatedTotal;
        
        if (currentProgress >= 100) {
          clearInterval(interval);
          setDownloads((prev) =>
            prev.map((d) =>
              d.id === movie.id
                ? {
                    ...d,
                    progress: 100,
                    status: 'completed',
                    loadedBytes: simulatedTotal,
                    totalBytes: simulatedTotal,
                    offlineUrl: targetUrl
                  }
                : d
            )
          );
        } else {
          setDownloads((prev) =>
            prev.map((d) => 
              d.id === movie.id 
                ? { 
                    ...d, 
                    progress: currentProgress, 
                    loadedBytes: simulatedLoaded, 
                    totalBytes: simulatedTotal 
                  } 
                : d
            )
          );
        }
      }, 300);
    }
  };

  const removeDownload = async (id) => {
    const item = downloads.find((d) => d.id === id);
    if (item && Capacitor.isNativePlatform()) {
      try {
        const isMkv = item.offlineUrl?.includes('.mkv') || item.localPath?.includes('.mkv');
        const fileName = `flixo_${id}.${isMkv ? 'mkv' : 'mp4'}`;
        const directory = item.directory || Directory.Data;

        await Filesystem.deleteFile({
          path: fileName,
          directory
        });
      } catch (e) {
        console.warn('Native file deletion cleanup notice:', e);
      }
    }
    setDownloads((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <DownloadContext.Provider value={{ downloads, startDownload, removeDownload }}>
      {children}
    </DownloadContext.Provider>
  );
};

export const useDownloads = () => useContext(DownloadContext);