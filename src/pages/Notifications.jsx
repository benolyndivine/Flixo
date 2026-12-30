import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { Bell, ArrowLeft, Play, Clock, Sparkles, Loader2, Tv, ShieldAlert, Trash2 } from 'lucide-react';

const formatTimeAgo = (timestamp) => {
  if (!timestamp) return 'Recently';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return timestamp;

  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return `${Math.max(1, seconds)}s ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 365) return `${days}d ago`;

  const years = Math.floor(days / 365);
  return `${years}y ago`;
};

const Notifications = () => {
  const navigate = useNavigate();
  const { user, is18Plus } = useAuth();

  const [activeTab, setActiveTab] = useState('movies'); // 'movies' | 'adult'
  const [movieNotifications, setMovieNotifications] = useState([]);
  const [adultNotifications, setAdultNotifications] = useState([]);
  
  // Timestamps stored in Firestore for cross-device account sync
  const [clearedTimestamps, setClearedTimestamps] = useState({ movies: 0, adult: 0 });
  
  const [hasUnreadMovies, setHasUnreadMovies] = useState(false);
  const [hasUnreadAdult, setHasUnreadAdult] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch notifications and user account clearance state from Firestore
  useEffect(() => {
    const fetchNotificationsAndSync = async () => {
      try {
        setLoading(true);

        let remoteClearedMovies = 0;
        let remoteClearedAdult = 0;

        if (user?.uid) {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const data = userSnap.data();
            if (data.clearedNotifications) {
              remoteClearedMovies = data.clearedNotifications.movies || 0;
              remoteClearedAdult = data.clearedNotifications.adult || 0;
              setClearedTimestamps({
                movies: remoteClearedMovies,
                adult: remoteClearedAdult,
              });
            }
          }
        }

        const lastReadMovies = Number(localStorage.getItem('lastRead_movies') || 0);
        const lastReadAdult = Number(localStorage.getItem('lastRead_adult') || 0);

        // 1. Fetch Mainstream Movies and Sort by Latest First
        const moviesSnap = await getDocs(collection(db, 'movies'));
        const movieList = moviesSnap.docs.map((docSnap) => ({
          id: docSnap.id,
          type: 'movie',
          ...docSnap.data(),
        })).sort((a, b) => {
          const timeA = new Date(a.createdAt || a.uploadedAt || 0).getTime();
          const timeB = new Date(b.createdAt || b.uploadedAt || 0).getTime();
          return timeB - timeA;
        });

        setMovieNotifications(movieList);

        const unreadM = movieList.some((item) => {
          const t = new Date(item.createdAt || item.uploadedAt || 0).getTime();
          return t > lastReadMovies && t > remoteClearedMovies;
        });
        setHasUnreadMovies(unreadM);

        // 2. Fetch Adult Subscribed Channel Notifications and Sort by Latest First
        if (user) {
          const subsSnap = await getDocs(collection(db, 'users', user.uid, 'subscriptions'));
          const subIds = subsSnap.docs.map((docSnap) => docSnap.id);
          const subNames = subsSnap.docs
            .map((docSnap) => docSnap.data().channelName?.toLowerCase())
            .filter(Boolean);

          if (subIds.length > 0 || subNames.length > 0) {
            const adultVideosSnap = await getDocs(collection(db, 'adult_videos'));
            const allAdultVideos = adultVideosSnap.docs.map((docSnap) => ({
              id: docSnap.id,
              type: 'adult',
              ...docSnap.data(),
            }));

            const matchedVideos = allAdultVideos.filter((video) => {
              const vChannelId = video.channelId || '';
              const vChannelName = (video.channel || video.star || '').toLowerCase();

              return (
                subIds.includes(vChannelId) ||
                subNames.some((name) => vChannelName.includes(name))
              );
            }).sort((a, b) => {
              const timeA = new Date(a.createdAt || a.uploadedAt || 0).getTime();
              const timeB = new Date(b.createdAt || b.uploadedAt || 0).getTime();
              return timeB - timeA;
            });

            setAdultNotifications(matchedVideos);

            const unreadA = matchedVideos.some((item) => {
              const t = new Date(item.createdAt || item.uploadedAt || 0).getTime();
              return t > lastReadAdult && t > remoteClearedAdult;
            });
            setHasUnreadAdult(unreadA);
          }
        }
      } catch (error) {
        console.error('Error fetching notifications:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchNotificationsAndSync();
  }, [user]);

  // Handle "Clear All" action synced across devices via Firebase
  const handleClearAll = async () => {
    const now = Date.now();
    const updatedCleared = {
      ...clearedTimestamps,
      [activeTab]: now,
    };
    setClearedTimestamps(updatedCleared);

    if (activeTab === 'movies') setHasUnreadMovies(false);
    if (activeTab === 'adult') setHasUnreadAdult(false);

    if (user?.uid) {
      try {
        const userRef = doc(db, 'users', user.uid);
        await setDoc(
          userRef,
          {
            clearedNotifications: updatedCleared,
          },
          { merge: true }
        );
      } catch (error) {
        console.error('Error syncing notification clearance to Firebase:', error);
      }
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    localStorage.setItem(`lastRead_${tab}`, Date.now().toString());
    if (tab === 'movies') setHasUnreadMovies(false);
    if (tab === 'adult') setHasUnreadAdult(false);
  };

  // Filter out notifications created before the clear timestamp for the active tab
  const activeClearTime = clearedTimestamps[activeTab] || 0;
  const rawList = activeTab === 'adult' ? adultNotifications : movieNotifications;
  const currentList = rawList.filter((item) => {
    const itemTime = new Date(item.createdAt || item.uploadedAt || 0).getTime();
    return itemTime > activeClearTime;
  });

  return (
    <div className="min-h-screen bg-black text-white px-4 py-4 pb-28 space-y-4">
      {/* Header with Clear All Button */}
      <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 bg-neutral-900 rounded-full text-white border border-neutral-800 hover:bg-neutral-800 transition-all active:scale-90 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div>
            <h1 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-red-600" />
              Notifications
            </h1>
            <p className="text-[11px] text-neutral-400">
              {activeTab === 'adult' 
                ? "New uploads from your subscribed adult studios" 
                : "Recently added movies & cinema releases"}
            </p>
          </div>
        </div>

        {currentList.length > 0 && (
          <button
            onClick={handleClearAll}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-xl text-neutral-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-red-500" />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {/* Dual Tab Toggle Bar (Visible when 18+ mode is ON) */}
      {is18Plus && (
        <div className="flex items-center gap-2 bg-neutral-900/80 p-1.5 rounded-2xl border border-neutral-800/80">
          <button
            onClick={() => handleTabChange('movies')}
            className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
              activeTab === 'movies'
                ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/50'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Movies & Series</span>
            {hasUnreadMovies && (
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse ml-0.5" />
            )}
          </button>

          <button
            onClick={() => handleTabChange('adult')}
            className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
              activeTab === 'adult'
                ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/50'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
            <span>Subscribed Studios</span>
            {hasUnreadAdult && (
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse ml-0.5" />
            )}
          </button>
        </div>
      )}

      {/* Notifications List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-neutral-400">
          <Loader2 className="w-8 h-8 animate-spin text-red-600" />
          <span className="text-xs font-semibold">Loading notifications...</span>
        </div>
      ) : currentList.length === 0 ? (
        <div className="text-center py-20 bg-neutral-900/40 rounded-2xl border border-neutral-800/60 p-6 space-y-2">
          <div className="w-12 h-12 bg-neutral-800/80 rounded-full flex items-center justify-center mx-auto text-neutral-500">
            {activeTab === 'adult' ? <Tv className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
          </div>
          <h3 className="text-xs font-bold text-neutral-300">
            {activeTab === 'adult' ? "No Subscribed Studio Uploads" : "No New Movie Releases"}
          </h3>
          <p className="text-[11px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
            {activeTab === 'adult' 
              ? "Subscribe to official studio channels in the 18+ Adult Zone to see their latest video uploads here." 
              : "Check back later for new cinema releases and original movies."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map((item) => (
            <div
              key={item.id}
              onClick={() => navigate(`/watch/${item.id}`)}
              className="flex gap-3 bg-neutral-900/60 border border-neutral-800/80 p-2.5 rounded-2xl cursor-pointer hover:border-red-600/50 transition-all active:scale-[0.98] group"
            >
              <div className="relative aspect-[16/10] w-28 shrink-0 rounded-xl overflow-hidden bg-neutral-950">
                <img
                  src={item.poster || item.img}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Play className="w-4 h-4 fill-white text-white" />
                </div>
              </div>

              <div className="flex flex-col justify-between py-0.5 flex-1 min-w-0">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[9px] font-bold text-red-500 uppercase tracking-wider bg-red-600/10 px-1.5 py-0.5 rounded border border-red-600/20">
                      {activeTab === 'adult' ? 'Studio Upload' : 'New Release'}
                    </span>
                    <span className="text-[9px] text-neutral-500 font-mono">
                      {formatTimeAgo(item.createdAt || item.uploadedAt || item.timeAgo)}
                    </span>
                  </div>

                  <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors truncate">
                    {item.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2 text-[10px] text-neutral-400">
                  <span className="truncate">{item.channel || item.star || item.category || 'Flixo'}</span>
                  {item.duration && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-2.5 h-2.5 text-red-500" />
                        {item.duration}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;