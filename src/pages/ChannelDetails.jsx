import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, getDocs, setDoc, deleteDoc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { 
  ArrowLeft, CheckCircle2, UserPlus, Check, Play, Eye, 
  Star, Clock, Video, Loader2 
} from 'lucide-react';

// Formats views into shorthand (e.g. 1000 -> 1k, 1000000 -> 1M)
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

// Formats upload dates dynamically into s, m, h, d, y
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

// Formats duration into MM:SS or HH:MM:SS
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

  if (hrs > 0) {
    return `${hrs}:${formattedMins}:${formattedSecs}`;
  }
  return `${mins}:${formattedSecs}`;
};

const ChannelDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [channel, setChannel] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscribersCount, setSubscribersCount] = useState(0);

  useEffect(() => {
    const fetchChannelAndVideos = async () => {
      try {
        setLoading(true);

        let channelData = null;
        const channelRef = doc(db, 'channels', id);
        const channelSnap = await getDoc(channelRef);

        if (channelSnap.exists()) {
          channelData = { id: channelSnap.id, ...channelSnap.data() };
        } else {
          const channelsSnap = await getDocs(collection(db, 'channels'));
          const found = channelsSnap.docs.find(
            (d) => d.id.toLowerCase() === id.toLowerCase() || d.data().name?.toLowerCase() === id.toLowerCase()
          );
          if (found) {
            channelData = { id: found.id, ...found.data() };
          }
        }

        setChannel(channelData);

        if (channelData) {
          setSubscribersCount(Number(channelData.subscribersCount || channelData.subscribers) || 0);
        }

        // Check if current user is subscribed
        if (user && channelData) {
          const subSnap = await getDoc(doc(db, 'users', user.uid, 'subscriptions', channelData.id));
          if (subSnap.exists()) {
            setIsSubscribed(true);
          }
        }

        // Fetch videos associated with this channel
        const adultVideosSnap = await getDocs(collection(db, 'adult_videos'));
        const allVideos = adultVideosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (channelData) {
          const clean = (s) => (s || '').toString().trim().toLowerCase();
          const channelName = clean(channelData.name);
          const channelId = clean(channelData.id);

          const matchedVideos = allVideos.filter((v) => {
            const vChannel = clean(v.channel);
            const vStar = clean(v.star);
            const vChannelId = clean(v.channelId);

            const matchById = channelId && (vChannelId === channelId || vChannel === channelId);
            const matchByName = channelName && (
              vChannel === channelName ||
              (vChannel && (vChannel.includes(channelName) || channelName.includes(vChannel))) ||
              vChannelId === channelName
            );
            const matchByStar = channelName && (
              vStar === channelName ||
              (vStar && (vStar.includes(channelName) || channelName.includes(vStar)))
            );

            return matchById || matchByName || matchByStar;
          });

          setVideos(matchedVideos.length > 0 ? matchedVideos : allVideos);
        } else {
          setVideos(allVideos);
        }
      } catch (error) {
        console.error('Error fetching channel details:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchChannelAndVideos();
  }, [id, user]);

  // Handle single-use user subscription state in Firestore
  const handleToggleSubscribe = async () => {
    if (!user) {
      alert('Please log in to subscribe.');
      return;
    }
    if (!navigator.onLine) {
      alert('Subscribing requires an active internet connection.');
      return;
    }

    const channelId = channel.id;
    const subRef = doc(db, 'users', user.uid, 'subscriptions', channelId);
    const channelRef = doc(db, 'channels', channelId);

    try {
      if (isSubscribed) {
        setIsSubscribed(false);
        setSubscribersCount((prev) => Math.max(0, prev - 1));

        await deleteDoc(subRef);
        await updateDoc(channelRef, { subscribersCount: increment(-1) }).catch(() => {});
      } else {
        setIsSubscribed(true);
        setSubscribersCount((prev) => prev + 1);

        await setDoc(subRef, {
          channelId,
          channelName: channel.name || '',
          subscribedAt: new Date().toISOString(),
        });
        await updateDoc(channelRef, { subscribersCount: increment(1) }).catch(() => {});
      }
    } catch (error) {
      console.error('Error toggling subscription:', error);
      // Revert optimistic updates on error
      setIsSubscribed(!isSubscribed);
      setSubscribersCount((prev) => (isSubscribed ? prev + 1 : prev - 1));
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black text-neutral-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
        <span className="text-xs font-semibold tracking-wider">Loading Studio Catalog...</span>
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="min-h-screen bg-black text-white p-4 space-y-4">
        <button 
          onClick={() => navigate('/18+', { state: { tab: 'channels' } })} 
          className="p-2 hover:bg-neutral-900 rounded-full cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="text-center py-20 text-xs text-neutral-500">
          Channel or studio not found in database.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white pb-28">
      {/* Banner & Navigation */}
      <div className="relative h-44 w-full bg-neutral-950 overflow-hidden">
        <img src={channel.banner} alt={channel.name} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/30" />

        <button
          onClick={() => navigate('/18+', { state: { tab: 'channels' } })}
          className="absolute top-4 left-4 p-2.5 bg-black/60 backdrop-blur-md rounded-full text-white border border-neutral-800 hover:bg-black transition-all active:scale-90 z-10 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="absolute top-4 right-4 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-xl border border-neutral-700/60 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-red-500" />
          <span className="text-[10px] font-bold text-neutral-200 uppercase tracking-widest">
            Official Studio
          </span>
        </div>
      </div>

      {/* Header Info & Subscribe Button */}
      <div className="px-4 space-y-4 relative -mt-10">
        <div className="flex items-end justify-between">
          <img
            src={channel.logo}
            alt={channel.name}
            className="w-20 h-20 rounded-2xl object-cover border-4 border-black ring-2 ring-red-600 shadow-2xl bg-neutral-950"
          />

          <button
            onClick={handleToggleSubscribe}
            className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 shadow-lg cursor-pointer ${
              isSubscribed
                ? 'bg-neutral-800 border border-neutral-700 text-neutral-300'
                : 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-red-950/60'
            }`}
          >
            {isSubscribed ? (
              <>
                <Check className="w-4 h-4 text-red-500" />
                <span>Subscribed</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Subscribe</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-1">
          <h1 className="text-lg font-black text-white tracking-wide flex items-center gap-2">
            {channel.name}
          </h1>

          <div className="flex items-center gap-2.5 text-[11px] text-neutral-400 font-medium">
            <span className="text-red-500 font-bold">{formatViews(subscribersCount)} Subscribers</span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Video className="w-3.5 h-3.5 text-neutral-400" />
              {videos.length} {videos.length === 1 ? 'Video' : 'Videos'}
            </span>
          </div>

          <p className="text-xs text-neutral-300 leading-relaxed pt-1">
            {channel.description || 'Official studio channel catalog streaming on Flixo.'}
          </p>
        </div>

        <div className="border-b border-neutral-800/80 pt-2" />

        {/* Video Grid */}
        <div className="space-y-3 pt-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-neutral-400">
            Studio Videos & Catalog ({videos.length})
          </h2>

          {videos.length === 0 ? (
            <div className="text-center py-12 bg-neutral-900/40 rounded-2xl border border-neutral-800/60 p-4 space-y-1">
              <p className="text-xs text-neutral-400 font-semibold">No videos found for this studio catalog yet.</p>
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
                      <span className="text-neutral-300 font-semibold truncate">
                        {item.channel || channel.name || item.star || 'Official'}
                      </span>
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
                        <span>{item.rating || '8.8'}</span>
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

export default ChannelDetails;