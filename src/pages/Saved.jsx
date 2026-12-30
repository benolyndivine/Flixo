import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { ArrowLeft, Film, Flame, Play, Bookmark } from 'lucide-react';

const Saved = () => {
  const { user, is18Plus } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Get type from URL query string: ?type=movies or ?type=adult
  const currentType = searchParams.get('type') === 'adult' ? 'adult' : 'movies';

  const [savedVideos, setSavedVideos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSavedVideos = async () => {
      if (!user) return;
      try {
        setLoading(true);
        const querySnapshot = await getDocs(collection(db, 'users', user.uid, 'saved_videos'));
        const allSaved = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        if (currentType === 'adult') {
          setSavedVideos(allSaved.filter((item) => item.collection === 'adult_videos'));
        } else {
          setSavedVideos(allSaved.filter((item) => item.collection === 'movies'));
        }
      } catch (error) {
        console.error('Error fetching saved videos:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSavedVideos();
  }, [user, currentType]);

  return (
    <div className="min-h-screen bg-black text-white px-4 py-4 space-y-5 pb-24">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/profile')}
          className="p-2 bg-neutral-900/80 border border-neutral-800 rounded-full text-white active:scale-95 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-lg font-black tracking-wide text-white flex items-center gap-2 uppercase">
            {currentType === 'adult' ? (
              <>
                <Flame className="w-5 h-5 text-red-500" />
                <span>18+ Saved Videos</span>
              </>
            ) : (
              <>
                <Film className="w-5 h-5 text-red-500" />
                <span>Saved Movies</span>
              </>
            )}
          </h1>
          <p className="text-[11px] text-neutral-400">
            {savedVideos.length} {savedVideos.length === 1 ? 'item' : 'items'} in your bookmark library
          </p>
        </div>
      </div>

      {/* Filter Tabs Header */}
      <div className="flex items-center gap-2 bg-neutral-900/80 p-1 rounded-xl border border-neutral-800">
        <button
          onClick={() => setSearchParams({ type: 'movies' })}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            currentType === 'movies'
              ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>Saved Movies</span>
        </button>

        {is18Plus && (
          <button
            onClick={() => setSearchParams({ type: 'adult' })}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              currentType === 'adult'
                ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>18+ Saved</span>
          </button>
        )}
      </div>

      {/* Video Content Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 pt-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="aspect-[16/10] rounded-xl bg-neutral-900 relative overflow-hidden">
                <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />
              </div>
              <div className="h-3 w-3/4 bg-neutral-800 rounded-full animate-pulse" />
              <div className="h-2.5 w-1/2 bg-neutral-800 rounded-full animate-pulse" />
            </div>
          ))}
          <style>{`@keyframes shimmer { 100% { transform: translateX(100%); } }`}</style>
        </div>
      ) : savedVideos.length === 0 ? (
        <div className="text-center py-16 bg-neutral-900/40 rounded-2xl border border-neutral-800/60 space-y-2">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-600/10 border border-red-600/20 flex items-center justify-center">
            <Bookmark className="w-6 h-6 text-red-500" />
          </div>
          <p className="text-xs text-neutral-300 font-semibold">Nothing saved here yet</p>
          <p className="text-[10px] text-neutral-500">Tap the bookmark icon on any title to add it here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 pt-1">
          {savedVideos.map((item) => (
            <div
              key={item.id}
              onClick={() => navigate(`/watch/${item.id}`)}
              className="group relative flex flex-col cursor-pointer active:scale-95 transition-transform"
            >
              <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-neutral-900 border border-neutral-800 shadow-md">
                <img
                  src={item.poster}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="p-2 bg-red-600 rounded-full text-white shadow-lg">
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  </div>
                </div>
              </div>

              <p className="text-xs font-semibold text-neutral-200 mt-1.5 truncate">
                {item.title}
              </p>
              <p className="text-[10px] text-neutral-500 truncate">
                {item.star || item.category || 'Flixo Saved'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Saved;