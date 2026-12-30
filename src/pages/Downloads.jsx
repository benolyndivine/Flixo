import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2, Play, CheckCircle2, Loader2, Download, HardDrive } from 'lucide-react';
import { useDownloads } from '../context/DownloadContext';

const formatBytes = (bytes) => {
  if (!bytes || bytes === 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
};

const Downloads = () => {
  const navigate = useNavigate();
  const { downloads = [], removeDownload } = useDownloads() || {};

  const active = downloads.filter((d) => d.status === 'downloading');
  const completed = downloads.filter((d) => d.status === 'completed');

  return (
    <div className="min-h-screen bg-black text-white p-4 space-y-6 pb-28">
      {/* Header Bar */}
      <div className="flex items-center gap-3 border-b border-neutral-800 pb-4">
        <button
          onClick={() => navigate(-1)}
          className="p-2 bg-neutral-900/80 border border-neutral-800 hover:bg-neutral-800 rounded-full cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-black uppercase tracking-wider flex items-center gap-2">
            <Download className="w-5 h-5 text-red-600" />
            Download Manager
          </h1>
          <p className="text-[11px] text-neutral-400 mt-0.5">Watch anywhere, even offline</p>
        </div>
      </div>

      {/* Active Download Progress */}
      {active.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-red-500 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            Downloading ({active.length})
          </h2>
          {active.map((item) => (
            <div key={item.id} className="bg-neutral-900/80 border border-neutral-800 p-3 rounded-2xl space-y-2.5">
              <div className="flex items-center gap-3">
                <img src={item.poster} alt={item.title} className="w-12 h-16 object-cover rounded-lg bg-neutral-950" />
                <div className="flex-1 min-w-0">
                  <h3 className="text-xs font-bold text-white truncate">{item.title}</h3>
                  <div className="flex items-center justify-between text-[11px] text-neutral-400 mt-1 pr-1">
                    <div className="flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-red-500" />
                      <span className="text-red-400 font-bold">{item.progress}%</span>
                    </div>
                    {/* Displaying MB/GB loaded vs total size */}
                    <span className="font-mono text-[10px] text-neutral-300">
                      {formatBytes(item.loadedBytes)} / {formatBytes(item.totalBytes || item.sizeBytes)}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => removeDownload(item.id)}
                  className="p-2 text-neutral-500 hover:text-red-500 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-red-600 to-red-400 h-full transition-all duration-300"
                  style={{ width: `${item.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Completed Downloads Available Offline */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
          <span className="w-1 h-3.5 bg-red-600 rounded-full inline-block" />
          Downloaded Movies ({completed.length})
        </h2>
        {completed.length === 0 ? (
          <div className="bg-neutral-900/30 border border-neutral-800/80 rounded-2xl p-8 text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-600/10 border border-red-600/20 flex items-center justify-center">
              <HardDrive className="w-6 h-6 text-red-500" />
            </div>
            <p className="text-xs text-neutral-300 font-semibold">No offline downloads yet</p>
            <p className="text-[10px] text-neutral-500">Downloaded movies will show up here for offline watching.</p>
          </div>
        ) : (
          completed.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between bg-neutral-900/60 border border-neutral-800 p-3 rounded-2xl hover:border-neutral-700 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img src={item.poster} alt={item.title} className="w-12 h-16 object-cover rounded-lg bg-neutral-950" />
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-white truncate">{item.title}</h3>
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 mt-1 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-md w-fit">
                    <CheckCircle2 className="w-3 h-3" /> Offline Ready
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => navigate(`/watch/${item.id}`)}
                  className="p-2.5 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white rounded-full cursor-pointer active:scale-95 transition-all shadow-md shadow-red-950/40"
                  title="Play Offline"
                >
                  <Play className="w-4 h-4 fill-white" />
                </button>
                <button
                  onClick={() => removeDownload(item.id)}
                  className="p-2 text-neutral-500 hover:text-red-500 cursor-pointer transition-colors"
                  title="Delete Download"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Downloads;