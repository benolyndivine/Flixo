import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, getDocs, updateDoc, increment, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { 
  ArrowLeft, Star, Eye, Video, Trophy, Play, Clock, Share2, Loader2, Film 
} from 'lucide-react';

const formatViews = (views) => {
  if (!views && views !== 0) return '0';
  if (typeof views === 'string' && /[kKmMbB]/.test(views)) return views;

  const num = Number(views);
  if (isNaN(num)) return '0';

  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  return num.toString();
};

const formatTimeAgo = (timestamp) => {
  if (!timestamp) return 'Recently';

  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return timestamp;

  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return `${Math.max(1, seconds)}s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 365) return `${days}d`;

  const years = Math.floor(days / 365);
  return `${years}y`;
};

const formatDuration = (duration) => {
  if (!duration && duration !== 0) return '10:00';
  if (typeof duration === 'string' && duration.includes(':')) return duration;

  const totalSeconds = Number(duration);
  if (isNaN(totalSeconds)) return '10:00';

  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);

  const formattedMins = String(mins).padStart(2, '0');
  const formattedSecs = String(secs).padStart(2, '0');

  if (hrs > 0) return `${hrs}:${formattedMins}:${formattedSecs}`;
  return `${mins}:${formattedSecs}`;
};

// Converts 2 or 3-letter country codes to 2-letter ISO codes for flagcdn image URLs
const getCountryIso2 = (code) => {
  if (!code) return 'in';
  const clean = code.trim().toUpperCase();
  const map = {
    IND: 'in', IN: 'in',
    USA: 'us', US: 'us',
    GBR: 'gb', UK: 'gb',
    CAN: 'ca', CA: 'ca',
    AUS: 'au', AU: 'au',
    BRA: 'br', BR: 'br',
    RUS: 'ru', RU: 'ru',
    JPN: 'jp', JP: 'jp',
    KOR: 'kr', KR: 'kr',
    CHN: 'cn', CN: 'cn',
    GER: 'de', DE: 'de',
    FRA: 'fr', FR: 'fr',
    ITA: 'it', IT: 'it',
    ESP: 'es', ES: 'es',
    IRN: 'ir', IR: 'ir',
  };
  if (map[clean]) return map[clean];
  if (clean.length === 2) return clean.toLowerCase();
  return 'in';
};

const PornstarDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [star, setStar] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    let unsubscribeStar = null;

    const initializeStarProfile = async () => {
      try {
        setLoading(true);

        let starRef = doc(db, 'pornstars', id);
        let starSnap = await getDoc(starRef);
        let targetDocId = id;

        if (!starSnap.exists()) {
          const starsSnap = await getDocs(collection(db, 'pornstars'));
          const found = starsSnap.docs.find(
            (d) => d.id.toLowerCase() === id.toLowerCase() || d.data().name?.toLowerCase() === id.toLowerCase()
          );
          if (found) {
            targetDocId = found.id;
            starRef = doc(db, 'pornstars', targetDocId);
            starSnap = await getDoc(starRef);
          }
        }

        if (!starSnap.exists()) {
          if (isMounted) setLoading(false);
          return;
        }

        const starData = { id: starSnap.id, ...starSnap.data() };
        setStar(starData);

        // Atomically increment view count on mount[cite: 1]
        try {
          await updateDoc(starRef, {
            viewsCount: increment(1)
          });
        } catch (e) {
          console.warn('Pornstar view count increment fallback update:', e);
        }

        // Real-time listener for live view count updates[cite: 1]
        unsubscribeStar = onSnapshot(starRef, (docSnapshot) => {
          if (!isMounted) return;
          if (docSnapshot.exists()) {
            setStar({ id: docSnapshot.id, ...docSnapshot.data() });
          }
        });

        // Fetch and filter videos starring this specific star
        const adultVideosSnap = await getDocs(collection(db, 'adult_videos'));
        const allVideos = adultVideosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        const starName = (starData.name || '').trim().toLowerCase();
        const matchedVideos = allVideos.filter((v) => {
          const vStar = (v.star || '').trim().toLowerCase();
          const vStarId = v.starId || '';
          return (
            vStarId === targetDocId ||
            vStar === starName ||
            vStar.includes(starName) ||
            starName.includes(vStar)
          );
        });

        if (isMounted) {
          setVideos(matchedVideos);
        }
      } catch (error) {
        console.error('Error fetching star details:', error);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initializeStarProfile();

    return () => {
      isMounted = false;
      if (unsubscribeStar) unsubscribeStar();
    };
  }, [id]);

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: star?.name || 'Star Profile',
        url: window.location.href,
      }).catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Profile link copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black text-neutral-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
        <span className="text-xs font-semibold tracking-wider">Loading Star Profile...</span>
      </div>
    );
  }

  if (!star) {
    return (
      <div className="min-h-screen bg-black text-white p-4 space-y-4">
        <button 
          onClick={() => navigate('/18+', { state: { tab: 'pornstars' } })} 
          className="p-2 hover:bg-neutral-900 rounded-full cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="text-center py-20 text-xs text-neutral-500">
          Star profile details not found in database.
        </div>
      </div>
    );
  }

  const displayViews = formatViews(star.viewsCount || star.views || 0);
  const iso2Code = getCountryIso2(star.flag);

  return (
    <div className="min-h-screen bg-black text-white pb-28">
      {/* Hero Poster Banner */}
      <div className="relative h-96 w-full bg-neutral-950 overflow-hidden">
        <img
          src={star.img}
          alt={star.name}
          className="w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/20" />

        <button
          onClick={() => navigate('/18+', { state: { tab: 'pornstars' } })}
          className="absolute top-4 left-4 p-2.5 bg-black/60 backdrop-blur-md rounded-full text-white border border-neutral-800 hover:bg-black transition-all active:scale-90 z-10 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <button
          onClick={handleShare}
          className="absolute top-4 right-4 p-2.5 bg-black/60 backdrop-blur-md rounded-full text-white border border-neutral-800 hover:bg-black transition-all active:scale-90 z-10 cursor-pointer"
        >
          <Share2 className="w-5 h-5" />
        </button>

        <div className="absolute bottom-4 left-4 right-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 bg-amber-500 text-black font-black px-2.5 py-0.5 rounded-lg text-xs shadow-md">
              <Trophy className="w-3.5 h-3.5" />
              <span>#{star.rank || '1'}</span>
            </span>

            <span className="bg-neutral-900/90 backdrop-blur-md border border-neutral-700/80 px-2 py-1 rounded-lg flex items-center justify-center">
              <img
                src={`https://flagcdn.com/24x18/${iso2Code}.png`}
                alt={star.flag || 'Country Flag'}
                className="w-5 h-3.5 object-cover rounded-sm shadow-sm"
              />
            </span>
          </div>

          <h1 className="text-2xl font-black text-white tracking-wide leading-tight">
            {star.name}
          </h1>

          <div className="flex items-center gap-1 text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 w-fit text-xs">
            <Star className="w-3.5 h-3.5 fill-amber-400" />
            <span>{star.rating || '8.9'}</span>
          </div>
        </div>
      </div>

      {/* Stats Counter Row */}
      <div className="px-4 py-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3 flex items-center gap-3">
            <div className="p-2.5 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500 shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-neutral-400 uppercase font-semibold">Views</p>
              <p className="text-sm font-black text-white">{displayViews}</p>
            </div>
          </div>

          <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3 flex items-center gap-3">
            <div className="p-2.5 bg-red-600/15 rounded-xl border border-red-600/30 text-red-500 shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-neutral-400 uppercase font-semibold">Videos</p>
              <p className="text-sm font-black text-white">{videos.length}</p>
            </div>
          </div>
        </div>

        {/* Videos Starring Section */}
        <div className="space-y-3 pt-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-neutral-300">
            Videos Starring {star.name} ({videos.length})
          </h2>

          {videos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 bg-neutral-900/30 border border-neutral-800/60 rounded-2xl text-center space-y-2">
              <Film className="w-8 h-8 text-neutral-600" />
              <p className="text-xs text-neutral-400">No videos declared for {star.name} yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {videos.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/watch/${item.id}`)}
                  className="group flex flex-col bg-neutral-900/40 border border-neutral-800/80 rounded-2xl overflow-hidden hover:border-red-600/60 transition-all duration-300 shadow-xl cursor-pointer active:scale-95"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-950">
                    <img
                      src={item.poster || item.img}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="p-2.5 sm:p-3 bg-red-600/90 rounded-full text-white shadow-xl shadow-red-950/80 backdrop-blur-sm group-hover:scale-110 transition-transform">
                        <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-3 space-y-1 sm:space-y-1.5">
                    <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors truncate">
                      {item.title}
                    </h3>

                    <div className="flex items-center justify-between text-[10px] text-neutral-400 gap-1">
                      <span className="text-neutral-300 font-semibold truncate">{item.channel || star.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="flex items-center gap-0.5 text-red-400 font-bold">
                          <Eye className="w-3 h-3 text-red-500" />
                          {formatViews(item.viewsCount || item.views)}
                        </span>
                        <span>•</span>
                        <span>{formatTimeAgo(item.createdAt || item.uploadedAt || item.timeAgo)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-neutral-800/60 text-[10px]">
                      <span className="flex items-center gap-1 text-neutral-400 font-mono font-medium">
                        <Clock className="w-3 h-3 text-red-500" />
                        <span>{formatDuration(item.duration)}</span>
                      </span>

                      <span className="flex items-center gap-1 text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded-md border border-amber-500/20">
                        <Star className="w-3 h-3 fill-amber-400" />
                        <span>{item.rating || '8.9'}</span>
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PornstarDetails;