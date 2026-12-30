import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase/firebase';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { useUpload } from '../context/UploadContext';
import {
  ArrowLeft, Film, Video, Star, Grid, Tv, CheckCircle2, RefreshCw,
  UploadCloud, Zap, Timer, Database, Loader2, EyeOff, XCircle
} from 'lucide-react';

const TAB_THEME = {
  movies: { label: 'Movies', icon: Film, accentHex: '#E63950', grad: 'from-red-600 to-red-700', ring: 'border-red-700/40', chipText: 'text-red-400', tabActive: 'bg-red-600 shadow-red-950/40' },
  adult_videos: { label: 'Adult Videos', icon: Video, accentHex: '#D946EF', grad: 'from-fuchsia-600 to-purple-700', ring: 'border-fuchsia-700/40', chipText: 'text-fuchsia-400', tabActive: 'bg-fuchsia-600 shadow-fuchsia-950/40' },
  pornstars: { label: 'Pornstars', icon: Star, accentHex: '#D4AF37', grad: 'from-amber-500 to-yellow-600', ring: 'border-amber-600/40', chipText: 'text-amber-400', tabActive: 'bg-amber-500 shadow-amber-950/40' },
  adult_categories: { label: 'Adult Categories', icon: Grid, accentHex: '#22D3EE', grad: 'from-cyan-500 to-teal-600', ring: 'border-cyan-600/40', chipText: 'text-cyan-400', tabActive: 'bg-cyan-500 shadow-cyan-950/40' },
  movie_categories: { label: 'Movie Categories', icon: Grid, accentHex: '#FB7185', grad: 'from-rose-500 to-red-600', ring: 'border-rose-600/40', chipText: 'text-rose-400', tabActive: 'bg-rose-500 shadow-rose-950/40' },
  channels: { label: 'Channels', icon: Tv, accentHex: '#38BDF8', grad: 'from-sky-500 to-blue-700', ring: 'border-sky-600/40', chipText: 'text-sky-400', tabActive: 'bg-sky-500 shadow-sky-950/40' },
};

const collectionsList = Object.keys(TAB_THEME).map((id) => ({ id, label: TAB_THEME[id].label, icon: TAB_THEME[id].icon }));

const formatBytes = (bytes) => {
  if (!bytes || bytes === 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
};

const formatSpeed = (bytesPerSec) => {
  if (!bytesPerSec || bytesPerSec <= 0) return '0.00 KB/s';
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
};

const formatETA = (totalSeconds) => {
  if (!totalSeconds || isNaN(totalSeconds) || totalSeconds <= 0) return '0s';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

const formatSeconds = (ms) => `${(ms / 1000).toFixed(2)}s`;

const UploadCenter = () => {
  const navigate = useNavigate();
  const { activeUpload, cancelUpload } = useUpload();
  const [activeTab, setActiveTab] = useState('movies');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const [hiddenIds, setHiddenIds] = useState({});
  const [brokenImageIds, setBrokenImageIds] = useState({});

  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [syncStats, setSyncStats] = useState(null);
  const timerRef = useRef(null);
  const startRef = useRef(0);
  const prevUploadingRef = useRef(activeUpload.isUploading);

  const theme = TAB_THEME[activeTab];

  const startTimer = () => {
    startRef.current = performance.now();
    setLiveElapsedMs(0);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setLiveElapsedMs(performance.now() - startRef.current);
    }, 80);
  };

  const stopTimer = () => {
    clearInterval(timerRef.current);
  };

  const fetchCollectionItems = async (colName) => {
    try {
      setLoading(true);
      setSyncStats(null);
      setBrokenImageIds({});
      startTimer();

      let fetched = [];
      try {
        const q = query(collection(db, colName), orderBy('createdAt', 'desc'), limit(50));
        const querySnapshot = await getDocs(q);
        querySnapshot.forEach((docSnap) => fetched.push({ id: docSnap.id, ...docSnap.data() }));
      } catch (error) {
        const fallbackSnap = await getDocs(collection(db, colName));
        fallbackSnap.forEach((docSnap) => fetched.push({ id: docSnap.id, ...docSnap.data() }));
      }

      const elapsedMs = performance.now() - startRef.current;
      const sizeBytes = new TextEncoder().encode(JSON.stringify(fetched)).length;
      const speedMBps = elapsedMs > 0 ? sizeBytes / 1024 / 1024 / (elapsedMs / 1000) : 0;

      setItems(fetched);
      setSyncStats({ elapsedMs, sizeBytes, speedMBps, count: fetched.length });
    } finally {
      stopTimer();
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCollectionItems(activeTab);
    return () => stopTimer();
  }, [activeTab]);

  useEffect(() => {
    if (prevUploadingRef.current && !activeUpload.isUploading) {
      if (activeUpload.targetTab) {
        setActiveTab(activeUpload.targetTab);
        fetchCollectionItems(activeUpload.targetTab);
      } else {
        fetchCollectionItems(activeTab);
      }
    }
    prevUploadingRef.current = activeUpload.isUploading;
  }, [activeUpload.isUploading]);

  const handleHideItem = (id) => {
    setHiddenIds((prev) => ({
      ...prev,
      [activeTab]: [...(prev[activeTab] || []), id]
    }));
  };

  const handleHideAll = () => {
    const currentVisibleIds = items
      .filter((item) => !(hiddenIds[activeTab] || []).includes(item.id))
      .map((item) => item.id);

    setHiddenIds((prev) => ({
      ...prev,
      [activeTab]: [...(prev[activeTab] || []), ...currentVisibleIds]
    }));
  };

  const visibleItems = items.filter((item) => !(hiddenIds[activeTab] || []).includes(item.id));

  return (
    <div className="min-h-screen bg-black text-white px-4 py-6 pb-28 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 rounded-full cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div>
            <h1 className="text-base font-black uppercase tracking-wider flex items-center gap-2">
              <UploadCloud className="w-5 h-5" style={{ color: theme.accentHex }} />
              <span>Admin Upload Center</span>
            </h1>
            <p className="text-[10px] text-neutral-400">Live view of uploaded database items & media streams</p>
          </div>
        </div>

        <button
          onClick={() => fetchCollectionItems(activeTab)}
          disabled={loading}
          className="p-2 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 rounded-xl text-neutral-300 hover:text-white cursor-pointer disabled:opacity-50"
          title="Refresh List"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Collection Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {collectionsList.map((t) => {
          const Icon = t.icon;
          const tTheme = TAB_THEME[t.id];
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive ? `${tTheme.tabActive} text-white shadow-lg` : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* --- LIVE BACKGROUND UPLOADING CARD WITH MB/GB PROGRESS & CANCEL --- */}
      {activeUpload.isUploading && (
        <div className="rounded-2xl border border-red-500/50 bg-neutral-900/95 p-4 space-y-3 shadow-2xl shadow-red-950/40 animate-in fade-in duration-200">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-red-500 shrink-0" />
              <div>
                <p className="font-bold text-white uppercase tracking-wider text-[11px]">Background Upload in Progress</p>
                <p className="text-[10px] text-neutral-400 truncate max-w-[210px]">{activeUpload.fileName || 'Uploading file...'}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono font-black text-red-400 text-sm">{activeUpload.progress}%</span>
              <button
                onClick={cancelUpload}
                className="flex items-center gap-1 px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-800/80 rounded-xl text-red-300 text-[11px] font-bold cursor-pointer transition-all"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          <div className="w-full bg-neutral-800 h-2 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-600 to-red-500 transition-all duration-200"
              style={{ width: `${activeUpload.progress}%` }}
            />
          </div>

          {/* Uploaded Size / Total Size and Stats */}
          <div className="flex items-center justify-between pt-1 border-t border-neutral-800 text-[10px] text-neutral-400 font-mono">
            <span className="text-neutral-300 font-bold">
              {formatBytes(activeUpload.loadedBytes)} / {formatBytes(activeUpload.totalBytes)}
            </span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-400" />
                {formatSpeed(activeUpload.speedBytesPerSec)}
              </span>
              <span className="flex items-center gap-1">
                <Timer className="w-3 h-3 text-cyan-400" />
                {formatETA(activeUpload.estimatedTimeRemainingSec)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Sync status panel */}
      <div className={`rounded-2xl border ${theme.ring} bg-neutral-900/60 p-3`}>
        {loading ? (
          <div className="flex items-center gap-3">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: theme.accentHex }} />
            <div className="flex-1">
              <p className="text-[11px] font-bold text-neutral-200">Syncing {theme.label.toLowerCase()} from Firebase…</p>
              <p className="text-[10px] text-neutral-500">Elapsed {formatSeconds(liveElapsedMs)}</p>
            </div>
            <div className="w-24 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r ${theme.grad} animate-pulse`}
                style={{ width: '70%' }}
              />
            </div>
          </div>
        ) : syncStats ? (
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Synced with Account</span>
            </div>
            <div className="flex items-center gap-4 text-[10px] text-neutral-400">
              <span className="flex items-center gap-1"><Timer className="w-3 h-3" style={{ color: theme.accentHex }} />{formatSeconds(syncStats.elapsedMs)}</span>
              <span className="flex items-center gap-1"><Database className="w-3 h-3" style={{ color: theme.accentHex }} />{formatBytes(syncStats.sizeBytes)}</span>
              <span className="flex items-center gap-1"><Zap className="w-3 h-3" style={{ color: theme.accentHex }} />{syncStats.speedMBps.toFixed(2)} MB/s</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Items Grid Header with Clear/Dismiss All View */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400">
            Uploaded Records ({visibleItems.length})
          </h2>

          {visibleItems.length > 0 && (
            <button
              onClick={handleHideAll}
              className="flex items-center gap-1.5 px-3 py-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-xl text-neutral-300 hover:text-white text-[11px] font-bold transition-all cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Clear View</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 bg-neutral-900/60 border border-neutral-800/80 p-3 rounded-2xl animate-pulse">
                <div className="w-12 h-12 rounded-xl bg-neutral-800 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-2.5 w-1/3 rounded bg-neutral-800" />
                  <div className="h-2 w-1/2 rounded bg-neutral-800/70" />
                  <div className="h-2 w-1/4 rounded bg-neutral-800/50" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="bg-neutral-900/40 border border-neutral-800/60 rounded-3xl p-8 text-center space-y-2">
            <p className="text-xs text-neutral-400">No active notifications/records in view for "{activeTab}".</p>
            <p className="text-[10px] text-neutral-500">Database records remain safe and synced on account storage.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {visibleItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between bg-neutral-900/60 border ${theme.ring} p-3 rounded-2xl gap-3 hover:bg-neutral-900 transition-colors`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {(item.poster || item.img || item.logo) && !brokenImageIds[item.id] ? (
                    <img
                      src={item.poster || item.img || item.logo}
                      alt=""
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-neutral-700"
                      onError={() => setBrokenImageIds((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center shrink-0">
                      <theme.icon className="w-5 h-5" style={{ color: theme.accentHex }} />
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-xs font-bold text-white truncate">
                      {item.title || item.name || 'Untitled Entry'}
                    </h3>
                    <p className="text-[10px] text-neutral-400 capitalize">
                      {activeTab.replace('_', ' ')} {item.category ? `• ${item.category}` : ''} {item.rating ? `• ⭐ ${item.rating}` : ''}
                    </p>
                    <p className="text-[9px] font-mono text-neutral-500 truncate">
                      ID: {item.id}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <span className={`text-[9px] bg-neutral-950 border ${theme.ring} ${theme.chipText} px-2 py-1 rounded-lg font-bold`}>
                    Active on S3
                  </span>
                  <button
                    onClick={() => handleHideItem(item.id)}
                    className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-neutral-400 hover:text-white transition-all cursor-pointer"
                    title="Dismiss from view"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default UploadCenter;