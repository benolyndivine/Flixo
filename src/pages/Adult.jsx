import React, { useState, useEffect, useMemo } from 'react';
import {
  Star,
  Tv,
  Grid,
  Flame,
  Play,
  Eye,
  Video,
  Trophy,
  Clock,
  CheckCircle2,
  UserPlus,
  Check,
  ArrowRight,
  Search,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';

// Helper function to format view counts cleanly (e.g. 1000 -> 1k, 1000000 -> 1M)
const formatViews = (views) => {
  if (!views && views !== 0) return '0';
  if (typeof views === 'string' && /[kKmMbB]/.test(views)) return views;

  const num = Number(views);
  if (isNaN(num)) return '0';

  if (num >= 1_000_000_000)
    return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (num >= 1_000_000)
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1_000)
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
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

// Converts country codes to ISO-2 for flagcdn rendering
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
    CHN: 'cn', CHN2: 'cn',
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

const subTabs = [
  { id: 'latest', label: 'Latest Videos', icon: Flame },
  { id: 'categories', label: 'Categories', icon: Grid },
  { id: 'pornstars', label: 'Pornstars', icon: Star },
  { id: 'channels', label: 'Channels', icon: Tv },
];

const Adult = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState(location.state?.tab || 'latest');
  const [subscribedChannels, setSubscribedChannels] = useState({});
  const [loading, setLoading] = useState(true);

  const [latestVideos, setLatestVideos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pornstars, setPornstars] = useState([]);
  const [channels, setChannels] = useState([]);

  // Filter & Search states
  const [videoSortBy, setVideoSortBy] = useState('newest'); // 'newest', 'views', 'rating'
  const [adultSearch, setAdultSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  useEffect(() => {
    const fetchAdultData = async () => {
      setLoading(true);

      const results = await Promise.allSettled([
        getDocs(collection(db, 'adult_videos')),
        getDocs(collection(db, 'adult_categories')),
        getDocs(collection(db, 'pornstars')),
        getDocs(collection(db, 'channels')),
      ]);

      const [videosResult, catResult, starsResult, channelsResult] = results;

      const allVideos =
        videosResult.status === 'fulfilled'
          ? videosResult.value.docs.map((doc) => ({
              id: doc.id,
              ...doc.data(),
            }))
          : [];

      if (videosResult.status === 'fulfilled') {
        setLatestVideos(allVideos);
      }

      // Combine explicitly created categories + in-use categories + presets
      const existingCategoryNames = new Set();
      const combinedCategories = [];

      if (catResult.status === 'fulfilled') {
        catResult.value.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const name = data.name || docSnap.id;
          if (name && !existingCategoryNames.has(name.toLowerCase())) {
            existingCategoryNames.add(name.toLowerCase());
            const matchingVideo = allVideos.find((v) => {
              const vCat = (v.category || v.catagory || '').toLowerCase();
              return (
                vCat.includes(name.toLowerCase()) ||
                name.toLowerCase().includes(vCat)
              );
            });
            const fallbackImg =
              matchingVideo?.poster ||
              matchingVideo?.img ||
              'https://images.unsplash.com/photo-1518791841217-8f162f1e1131';
            combinedCategories.push({
              id: docSnap.id,
              name,
              ...data,
              img: data.img || data.poster || fallbackImg,
            });
          }
        });
      }

      allVideos.forEach((v) => {
        const catName = (v.category || v.catagory || '').trim();
        if (catName && !existingCategoryNames.has(catName.toLowerCase())) {
          existingCategoryNames.add(catName.toLowerCase());
          combinedCategories.push({
            id: catName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: catName,
            img:
              v.poster ||
              v.img ||
              'https://images.unsplash.com/photo-1518791841217-8f162f1e1131',
          });
        }
      });

      const defaultPresets = [
        {
          name: 'Saree Sex',
          img: 'https://images.unsplash.com/photo-1518791841217-8f162f1e1131',
        },
        {
          name: 'Desi',
          img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
        },
        {
          name: 'South Indian',
          img: 'https://images.unsplash.com/photo-1517841905240-472988babdf9',
        },
        {
          name: 'College Romance',
          img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1',
        },
        {
          name: 'Bhabhi',
          img: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d',
        },
        {
          name: 'Uncensored',
          img: 'https://images.unsplash.com/photo-1519741497674-611481863552',
        },
      ];

      defaultPresets.forEach((p) => {
        if (!existingCategoryNames.has(p.name.toLowerCase())) {
          existingCategoryNames.add(p.name.toLowerCase());
          combinedCategories.push({
            id: p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: p.name,
            img: p.img,
          });
        }
      });

      setCategories(combinedCategories);

      if (starsResult.status === 'fulfilled') {
        const starsList = starsResult.value.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        starsList.sort((a, b) => {
          const rankA = Number(a.rank) || 999;
          const rankB = Number(b.rank) || 999;
          if (rankA !== rankB) return rankA - rankB;
          const ratingA = Number(a.rating) || 0;
          const ratingB = Number(b.rating) || 0;
          return ratingB - ratingA;
        });
        setPornstars(starsList);
      }

      if (channelsResult.status === 'fulfilled') {
        setChannels(
          channelsResult.value.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
        );
      }

      setLoading(false);
    };

    fetchAdultData();
  }, []);

  useEffect(() => {
    const fetchUserSubscriptions = async () => {
      if (!user) return;
      try {
        const subsSnap = await getDocs(
          collection(db, 'users', user.uid, 'subscriptions')
        );
        const subsMap = {};
        subsSnap.forEach((docSnap) => {
          subsMap[docSnap.id] = true;
        });
        setSubscribedChannels(subsMap);
      } catch (error) {
        console.error('Error loading subscriptions:', error);
      }
    };

    fetchUserSubscriptions();
  }, [user]);

  const toggleSubscribe = async (e, channel) => {
    e.stopPropagation();

    if (!user) {
      alert('Please log in to subscribe.');
      return;
    }
    if (!navigator.onLine) {
      alert('Subscribing requires an active internet connection.');
      return;
    }

    const channelId = channel.id;
    const isSubscribed = !!subscribedChannels[channelId];
    const subRef = doc(db, 'users', user.uid, 'subscriptions', channelId);
    const channelRef = doc(db, 'channels', channelId);

    setSubscribedChannels((prev) => ({
      ...prev,
      [channelId]: !isSubscribed,
    }));

    setChannels((prevChannels) =>
      prevChannels.map((ch) => {
        if (ch.id === channelId) {
          const currentCount = Number(ch.subscribersCount || ch.subscribers) || 0;
          return {
            ...ch,
            subscribersCount: isSubscribed
              ? Math.max(0, currentCount - 1)
              : currentCount + 1,
          };
        }
        return ch;
      })
    );

    try {
      if (isSubscribed) {
        await deleteDoc(subRef);
        await updateDoc(channelRef, {
          subscribersCount: increment(-1),
        });
      } else {
        await setDoc(subRef, {
          subscribedAt: new Date().toISOString(),
          channelName: channel.name,
          channelLogo: channel.logo || channel.banner || '',
        });
        await updateDoc(channelRef, {
          subscribersCount: increment(1),
        });
      }
    } catch (error) {
      console.error('Error updating subscription in cloud:', error);
      setSubscribedChannels((prev) => ({
        ...prev,
        [channelId]: isSubscribed,
      }));
    }
  };

  const getCategoryVideoCount = (catName, catId) => {
    if (!catName && !catId) return 0;
    const nameLower = (catName || '').toLowerCase();

    return latestVideos.filter((v) => {
      const vCat = (v.category || v.catagory || '').toLowerCase();
      const vCatId = v.categoryId || '';
      return (
        (vCatId && vCatId === catId) ||
        (vCat && (vCat.includes(nameLower) || nameLower.includes(vCat)))
      );
    }).length;
  };

  const getStarVideoCount = (starName, starId) => {
    if (!starName && !starId) return 0;
    const nameLower = (starName || '').toLowerCase();

    return latestVideos.filter((v) => {
      const vStar = (v.star || '').toLowerCase();
      const vStarId = v.starId || '';
      return (
        (vStarId && vStarId === starId) ||
        (vStar && (vStar.includes(nameLower) || nameLower.includes(vStar)))
      );
    }).length;
  };

  const getStarTotalViews = (star) => {
    if (star?.viewsCount !== undefined && star?.viewsCount !== null) {
      return formatViews(star.viewsCount);
    }
    if (star?.views !== undefined && star?.views !== null) {
      return formatViews(star.views);
    }

    const starName = star?.name;
    const starId = star?.id;
    if (!starName && !starId) return '0';
    const nameLower = (starName || '').toLowerCase();

    const matchingVideos = latestVideos.filter((v) => {
      const vStar = (v.star || '').toLowerCase();
      const vStarId = v.starId || '';
      return (
        (vStarId && vStarId === starId) ||
        (vStar && (vStar.includes(nameLower) || nameLower.includes(vStar)))
      );
    });

    const totalViews = matchingVideos.reduce((acc, v) => {
      const count = Number(v.viewsCount || v.views) || 0;
      return acc + count;
    }, 0);

    return formatViews(totalViews);
  };

  const getChannelVideoCount = (channelName, channelId) => {
    if (!channelName && !channelId) return 0;
    const clean = (s) => (s || '').toString().trim().toLowerCase();
    const nameLower = clean(channelName);
    const idLower = clean(channelId);

    return latestVideos.filter((v) => {
      const vChannel = clean(v.channel);
      const vStar = clean(v.star);
      const vChannelId = clean(v.channelId);

      const matchById =
        idLower && (vChannelId === idLower || vChannel === idLower);
      const matchByName =
        nameLower &&
        (vChannel === nameLower ||
          (vChannel &&
            (vChannel.includes(nameLower) || nameLower.includes(vChannel))) ||
          vChannelId === nameLower);
      const matchByStar =
        nameLower &&
        (vStar === nameLower ||
          (vStar && (vStar.includes(nameLower) || nameLower.includes(vStar))));

      return matchById || matchByName || matchByStar;
    }).length;
  };

  // Filtered and sorted videos for Tab 1
  const displayedVideos = useMemo(() => {
    let result = [...latestVideos];

    if (adultSearch.trim()) {
      const q = adultSearch.toLowerCase().trim();
      result = result.filter((item) => {
        const title = (item.title || '').toLowerCase();
        const cat = (item.category || item.catagory || '').toLowerCase();
        const ch = (item.channel || '').toLowerCase();
        const star = (item.star || '').toLowerCase();
        return (
          title.includes(q) ||
          cat.includes(q) ||
          ch.includes(q) ||
          star.includes(q)
        );
      });
    }

    if (videoSortBy === 'views') {
      result.sort(
        (a, b) =>
          (Number(b.viewsCount || b.views) || 0) -
          (Number(a.viewsCount || a.views) || 0)
      );
    } else if (videoSortBy === 'rating') {
      result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    }

    return result;
  }, [latestVideos, adultSearch, videoSortBy]);

  if (loading) {
    return (
      <div className="px-4 py-4 space-y-4 pb-24 bg-black min-h-screen text-white">
        <div className="h-16 w-full bg-neutral-900 rounded-3xl animate-pulse" />
        <div className="flex gap-2">
          {subTabs.map((t) => (
            <div
              key={t.id}
              className="h-9 w-24 bg-neutral-900 rounded-xl animate-pulse shrink-0"
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl overflow-hidden bg-neutral-900/60 p-2 space-y-2"
            >
              <div className="aspect-[16/10] bg-neutral-800 rounded-xl" />
              <div className="h-3 w-3/4 bg-neutral-800 rounded-full animate-pulse" />
              <div className="h-2 w-1/2 bg-neutral-800 rounded-full animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-4 space-y-4 pb-24 bg-black min-h-screen text-white">
      {/* ============================================================== */}
      {/* 1. LUXURY 18+ VIP STREAMING BANNER                             */}
      {/* ============================================================== */}
      <div className="relative overflow-hidden flex items-center justify-between bg-gradient-to-r from-red-950/40 via-neutral-900/90 to-neutral-950 border border-red-900/40 p-4 rounded-3xl backdrop-blur-xl shadow-2xl shadow-red-950/20">
        <div className="absolute -right-8 -top-8 w-28 h-28 bg-red-600/15 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-red-600 to-red-800 flex items-center justify-center border border-red-500/40 shadow-lg shadow-red-950 shrink-0">
            <Flame className="w-5 h-5 text-white fill-white/20" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-white tracking-wide uppercase">
                18+ Adult Zone
              </h2>
              <span className="text-[9px] font-black uppercase text-red-400 bg-red-600/20 px-1.5 py-0.5 rounded border border-red-600/30">
                VIP 4K
              </span>
            </div>
            <p className="text-[10px] text-neutral-400 font-medium">
              Private mature content & official verified studios
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowSearch(!showSearch)}
          className={`p-2 rounded-xl border transition-all active:scale-95 cursor-pointer ${
            showSearch || adultSearch
              ? 'bg-red-600 text-white border-red-500'
              : 'bg-neutral-900/80 border-neutral-800 text-neutral-400 hover:text-white'
          }`}
          title="Search in 18+"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Expandable Search Input */}
      {showSearch && (
        <div className="relative flex items-center animate-in fade-in duration-200">
          <Search className="w-4 h-4 text-red-500 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={adultSearch}
            onChange={(e) => setAdultSearch(e.target.value)}
            placeholder="Search adult videos, stars, categories..."
            className="w-full bg-neutral-900/90 border border-neutral-800 focus:border-red-600 rounded-2xl py-2.5 pl-10 pr-10 text-xs text-white placeholder-neutral-500 focus:outline-none transition-all"
            autoFocus
          />
          {adultSearch && (
            <button
              onClick={() => setAdultSearch('')}
              className="absolute right-3.5 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. SUB-TABS SEGMENTED SLIDER                                   */}
      {/* ============================================================== */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const count =
            tab.id === 'latest'
              ? latestVideos.length
              : tab.id === 'categories'
              ? categories.length
              : tab.id === 'pornstars'
              ? pornstars.length
              : channels.length;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/60 ring-1 ring-red-500/50'
                  : 'bg-neutral-900/90 border border-neutral-800/80 text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              <span
                className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-neutral-800 text-neutral-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* TAB 1: LATEST VIDEOS (MATCHING IMAGE 2 REFINED)               */}
      {/* ============================================================== */}
      {activeTab === 'latest' && (
        <div className="space-y-3">
          {/* Quick Sort Options */}
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold text-neutral-400">
              Showing {displayedVideos.length} Videos
            </span>
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { id: 'newest', label: 'Newest' },
                { id: 'views', label: 'Most Viewed' },
                { id: 'rating', label: 'Top Rated' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setVideoSortBy(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    videoSortBy === opt.id
                      ? 'bg-red-600/20 text-red-400 border border-red-600/30'
                      : 'text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {displayedVideos.length === 0 ? (
            <EmptyState message="No videos match your filter." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {displayedVideos.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/watch/${item.id}`)}
                  className="group flex flex-col bg-neutral-900/50 border border-neutral-800/80 rounded-2xl overflow-hidden hover:border-red-600/60 transition-all duration-300 shadow-xl cursor-pointer active:scale-95"
                >
                  {/* Video Thumbnail */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-950">
                    <img
                      src={item.poster || item.img}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Gradient scrim */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

                    {/* Top Badges: Quality & Rating */}
                    <span className="absolute top-2 left-2 bg-black/80 backdrop-blur-md text-[8px] font-black text-white px-1.5 py-0.5 rounded border border-white/10 uppercase tracking-widest">
                      4K
                    </span>

                    {item.rating && (
                      <span className="absolute top-2 right-2 bg-black/80 backdrop-blur-md text-[9px] font-black text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5">
                        <Star className="w-2.5 h-2.5 fill-amber-400" />
                        {item.rating}
                      </span>
                    )}

                    {/* Anchored Duration Badge */}
                    <span className="absolute bottom-2 right-2 bg-black/85 backdrop-blur-md text-[9px] font-mono font-bold text-neutral-200 px-1.5 py-0.5 rounded-md border border-white/10 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5 text-red-500" />
                      <span>{formatDuration(item.duration)}</span>
                    </span>

                    {/* Hover Play Button */}
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="p-3 bg-red-600 rounded-full text-white shadow-xl shadow-red-950 group-hover:scale-110 transition-transform">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>

                  {/* Card Details Area */}
                  <div className="p-2.5 sm:p-3 space-y-1.5">
                    <h3 className="text-xs font-bold text-white group-hover:text-red-500 transition-colors truncate">
                      {item.title}
                    </h3>

                    {/* Channel & Star with Verified Checkmark */}
                    <div className="flex items-center gap-1 text-[11px] text-neutral-300 font-semibold truncate">
                      <span className="truncate">
                        {item.channel || item.star || 'Original'}
                      </span>
                      <CheckCircle2 className="w-3 h-3 text-red-500 shrink-0" />
                    </div>

                    {/* Views & Upload Date */}
                    <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-0.5 border-t border-neutral-800/60 font-medium">
                      <span className="flex items-center gap-1 text-red-400 font-bold">
                        <Eye className="w-3 h-3 text-red-500" />
                        {formatViews(item.viewsCount || item.views)}
                      </span>
                      <span>
                        {formatTimeAgo(
                          item.createdAt || item.uploadedAt || item.timeAgo
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: CATEGORIES (MATCHING IMAGE 3 REFINED)                   */}
      {/* ============================================================== */}
      {activeTab === 'categories' && (
        <div className="space-y-3">
          {categories.length === 0 ? (
            <EmptyState message="No categories found in database." />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {categories.map((cat) => {
                const videoCount = getCategoryVideoCount(cat.name, cat.id);

                return (
                  <div
                    key={cat.id}
                    onClick={() => navigate(`/category/${cat.id}`)}
                    className="relative aspect-[16/10] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-neutral-950 border border-neutral-800/80 cursor-pointer group shadow-xl active:scale-95 transition-transform"
                  >
                    <img
                      src={cat.img || cat.poster}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(220,38,38,0.35),transparent_70%)] opacity-0 group-hover:opacity-100 transition-opacity" />

                    <div className="absolute inset-0 flex flex-col justify-end p-3 space-y-0.5">
                      <h3 className="text-xs font-black text-white uppercase tracking-wider leading-tight group-hover:text-red-500 transition-colors drop-shadow-md">
                        {cat.name}
                      </h3>
                      <p className="text-[10px] text-red-400 font-bold flex items-center gap-1">
                        <Video className="w-3 h-3 text-red-500" />
                        <span>
                          {videoCount} {videoCount === 1 ? 'Video' : 'Videos'}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: PORNSTARS (MATCHING IMAGE 4 REFINED)                    */}
      {/* ============================================================== */}
      {activeTab === 'pornstars' && (
        <div className="space-y-3">
          {pornstars.length === 0 ? (
            <EmptyState message="No stars listed in database." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {pornstars.map((star, index) => {
                const videoCount = getStarVideoCount(star.name, star.id);
                const totalViewsFormatted = getStarTotalViews(star);
                const iso2Code = getCountryIso2(star.flag);
                const displayRank = star.rank || index + 1;

                return (
                  <div
                    key={star.id}
                    onClick={() => navigate(`/pornstar/${star.id}`)}
                    className="group flex flex-col bg-neutral-900/60 border border-neutral-800/80 rounded-2xl overflow-hidden hover:border-red-600/50 transition-all duration-300 shadow-xl cursor-pointer active:scale-95"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-950">
                      <img
                        src={star.img}
                        alt={star.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />

                      {/* Rank Badge */}
                      <div
                        className={`absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black tracking-wide shadow-lg backdrop-blur-md border ${
                          displayRank === 1
                            ? 'bg-gradient-to-r from-amber-400 to-amber-600 text-black border-amber-300 shadow-amber-950/60'
                            : displayRank === 2
                            ? 'bg-gradient-to-r from-neutral-200 to-neutral-400 text-black border-white'
                            : displayRank === 3
                            ? 'bg-gradient-to-r from-amber-700 to-amber-900 text-white border-amber-600'
                            : 'bg-black/80 text-neutral-300 border-neutral-700'
                        }`}
                      >
                        <Trophy className="w-3 h-3" />
                        <span>#{displayRank}</span>
                      </div>

                      {/* Star Rating Badge */}
                      <span className="absolute top-2 right-2 bg-black/80 backdrop-blur-md text-[9px] font-black text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5">
                        ★ {star.rating || '9.0'}
                      </span>
                    </div>

                    <div className="p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="text-xs font-bold text-white truncate group-hover:text-red-500 transition-colors">
                          {star.name}
                        </h3>
                        <div className="bg-neutral-900 border border-neutral-700/80 px-1 py-0.5 rounded flex items-center justify-center shrink-0">
                          <img
                            src={`https://flagcdn.com/24x18/${iso2Code}.png`}
                            alt={star.flag || 'Flag'}
                            className="w-3.5 h-2.5 object-cover rounded-xs"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-1 border-t border-neutral-800/60 font-medium">
                        <span className="flex items-center gap-1 text-red-400 font-bold">
                          <Eye className="w-3 h-3 text-red-500" />
                          <span>{totalViewsFormatted}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Video className="w-3 h-3 text-neutral-500" />
                          <span>{videoCount} vids</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: CHANNELS / STUDIOS (MATCHING IMAGE 5 REFINED)           */}
      {/* ============================================================== */}
      {activeTab === 'channels' && (
        <div className="space-y-4">
          {channels.length === 0 ? (
            <EmptyState message="No channels added to database." />
          ) : (
            channels.map((ch) => {
              const isSubscribed = !!subscribedChannels[ch.id];
              const videoCount = getChannelVideoCount(ch.name, ch.id);
              const totalSubs =
                Number(ch.subscribersCount || ch.subscribers) || 0;

              return (
                <div
                  key={ch.id}
                  onClick={() => navigate(`/channel/${ch.id}`)}
                  className="group relative flex flex-col bg-neutral-900/60 border border-neutral-800/80 rounded-3xl overflow-hidden hover:border-red-600/50 transition-all duration-300 shadow-2xl cursor-pointer active:scale-[0.99]"
                >
                  {/* Widescreen Banner */}
                  <div className="relative h-32 w-full overflow-hidden bg-neutral-950">
                    <img
                      src={ch.banner}
                      alt={`${ch.name} Banner`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-neutral-900 via-neutral-900/40 to-transparent" />

                    <div className="absolute top-3 right-3 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-xl border border-neutral-700/80 flex items-center gap-1 shadow-lg">
                      <CheckCircle2 className="w-3.5 h-3.5 text-red-500" />
                      <span className="text-[9px] font-black text-neutral-200 uppercase tracking-widest">
                        Official Studio
                      </span>
                    </div>
                  </div>

                  {/* Channel Body */}
                  <div className="p-4 pt-0 space-y-3 relative">
                    <div className="flex items-end justify-between -mt-8">
                      <div className="relative">
                        <img
                          src={ch.logo}
                          alt={ch.name}
                          className="w-16 h-16 rounded-2xl object-cover border-2 border-neutral-900 ring-2 ring-red-600/90 shadow-2xl bg-neutral-950"
                        />
                      </div>

                      <button
                        onClick={(e) => toggleSubscribe(e, ch)}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 shadow-lg cursor-pointer ${
                          isSubscribed
                            ? 'bg-neutral-800/90 border border-neutral-700 text-neutral-300 hover:bg-neutral-700'
                            : 'bg-gradient-to-r from-red-600 to-red-700 text-white hover:from-red-500 hover:to-red-600 shadow-red-950/70'
                        }`}
                      >
                        {isSubscribed ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-red-500" />
                            <span>Subscribed</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Subscribe</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div>
                      <h3 className="text-base font-black text-white group-hover:text-red-500 transition-colors flex items-center gap-1.5">
                        {ch.name}
                      </h3>
                      <div className="flex items-center gap-3 text-[11px] text-neutral-400 mt-1 font-semibold">
                        <span className="text-red-400 font-bold">
                          {formatViews(totalSubs)} Subscribers
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Video className="w-3.5 h-3.5 text-neutral-400" />
                          {videoCount} {videoCount === 1 ? 'Video' : 'Videos'}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-1.5 line-clamp-1 leading-relaxed">
                        {ch.description ||
                          'Official verified streaming partner studio.'}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-neutral-800/80 flex items-center justify-between text-[11px] font-bold text-neutral-400 group-hover:text-white transition-colors">
                      <span>Explore Studio Catalog</span>
                      <ArrowRight className="w-4 h-4 text-red-500 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

const EmptyState = ({ message }) => (
  <div className="text-center py-16 bg-neutral-900/40 rounded-3xl border border-neutral-800/60 space-y-1">
    <p className="text-xs text-neutral-400 font-semibold">{message}</p>
  </div>
);

export default Adult;