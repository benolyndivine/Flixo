import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Play,
  Plus,
  Check,
  Info,
  Star,
  Clock,
  Flame,
  Sparkles,
  ChevronRight,
  TrendingUp,
  Compass,
  Film,
  Zap,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';

const RECENTLY_VIEWED_LIMIT = 12;

// Helper to push a movie ID to Firebase Firestore for cross-device sync
export const addToRecentlyViewed = async (user, movieId) => {
  if (!movieId) return;
  try {
    const localKey = 'flixo_recently_viewed';
    const existingLocal = JSON.parse(localStorage.getItem(localKey) || '[]');
    const updatedLocal = [
      movieId,
      ...existingLocal.filter((id) => id !== movieId),
    ].slice(0, RECENTLY_VIEWED_LIMIT);
    localStorage.setItem(localKey, JSON.stringify(updatedLocal));

    if (user?.uid) {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const currentRemote = userSnap.exists()
        ? userSnap.data().recentlyViewed || []
        : [];
      const updatedRemote = [
        movieId,
        ...currentRemote.filter((id) => id !== movieId),
      ].slice(0, RECENTLY_VIEWED_LIMIT);

      await setDoc(userRef, { recentlyViewed: updatedRemote }, { merge: true });
    }
  } catch (error) {
    console.error('Error saving recently viewed movie to cloud:', error);
  }
};

const CATEGORY_META = {
  trending: { title: 'Trending Now', accent: '🔥' },
  action: { title: 'Action & Thrillers', accent: '⚡' },
  comedy: { title: 'Comedy Central', accent: '😂' },
  drama: { title: 'Drama & Stories', accent: '🎭' },
  horror: { title: 'Horror & Paranormal', accent: '🎃' },
  romance: { title: 'Romance & Passion', accent: '💕' },
  scifi: { title: 'Sci-Fi & Universe', accent: '🚀' },
  'sci-fi': { title: 'Sci-Fi & Universe', accent: '🚀' },
  animation: { title: 'Animation & Anime', accent: '🎨' },
  documentary: { title: 'Documentaries', accent: '🎥' },
  family: { title: 'Family Favorites', accent: '👨‍👩‍👧' },
  crime: { title: 'Crime & Mystery', accent: '🕵️' },
  fantasy: { title: 'Fantasy Worlds', accent: '🧙' },
  thriller: { title: 'Psychological Thrillers', accent: '⚡' },
};

const getCategoryMeta = (category) => {
  const key = String(category).toLowerCase();
  if (CATEGORY_META[key]) return CATEGORY_META[key];
  return {
    title: category.charAt(0).toUpperCase() + category.slice(1),
    accent: '🎬',
  };
};

const QUICK_FILTERS = [
  'All',
  'Trending',
  'Action',
  'Sci-Fi',
  'Thriller',
  'Horror',
  'Drama',
  'Comedy',
];

const GENRE_DISCOVERY_TILES = [
  {
    name: 'Action',
    tagline: 'High Octane & Warfare',
    grad: 'from-rose-600 via-red-700 to-red-950',
    icon: Zap,
  },
  {
    name: 'Sci-Fi',
    tagline: 'Space & Cybernetics',
    grad: 'from-cyan-600 via-blue-700 to-indigo-950',
    icon: Compass,
  },
  {
    name: 'Horror',
    tagline: 'Supernatural & Dread',
    grad: 'from-purple-600 via-violet-800 to-black',
    icon: Flame,
  },
  {
    name: 'Thriller',
    tagline: 'Mystery & Crime',
    grad: 'from-emerald-600 via-teal-800 to-slate-950',
    icon: TrendingUp,
  },
  {
    name: 'Drama',
    tagline: 'Award Winning Stories',
    grad: 'from-amber-600 via-orange-700 to-neutral-950',
    icon: Sparkles,
  },
  {
    name: 'Comedy',
    tagline: 'Laughs & Entertainment',
    grad: 'from-fuchsia-600 via-pink-700 to-neutral-950',
    icon: Film,
  },
];

const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [movies, setMovies] = useState([]);
  const [heroMovies, setHeroMovies] = useState([]);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [watchlistIds, setWatchlistIds] = useState(new Set());
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  // Hero carousel touch gesture state
  const touchStartXRef = useRef(0);
  const touchEndXRef = useRef(0);
  const heroTimerRef = useRef(null);

  // Fetch all catalog movies and history
  useEffect(() => {
    let isMounted = true;

    const fetchHomeData = async () => {
      try {
        setLoading(true);

        const [moviesSnap, savedSnap] = await Promise.allSettled([
          getDocs(collection(db, 'movies')),
          user?.uid
            ? getDocs(collection(db, 'users', user.uid, 'saved_videos'))
            : Promise.resolve({ docs: [] }),
        ]);

        const moviesList =
          moviesSnap.status === 'fulfilled'
            ? moviesSnap.value.docs.map((docSnap) => ({
                id: docSnap.id,
                ...docSnap.data(),
              }))
            : [];

        if (!isMounted) return;
        setMovies(moviesList);

        // Curate Spotlight Carousel: prioritize marked featured movies or top-rated ones
        const featuredList = moviesList.filter((m) => m.featured);
        const topRatedList = [...moviesList].sort(
          (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)
        );

        const carouselPool = Array.from(
          new Set([...featuredList, ...topRatedList, ...moviesList])
        ).slice(0, 5);

        setHeroMovies(carouselPool);

        // Fetch user watchlist IDs for instant toggle state
        if (savedSnap.status === 'fulfilled' && savedSnap.value?.docs) {
          const ids = new Set(savedSnap.value.docs.map((d) => d.id));
          setWatchlistIds(ids);
        }

        // Fetch recently viewed
        let recentIds = [];
        if (user?.uid) {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists() && userSnap.data().recentlyViewed) {
            recentIds = userSnap.data().recentlyViewed;
          }
        }

        if (recentIds.length === 0) {
          const rawLocal = localStorage.getItem('flixo_recently_viewed');
          if (rawLocal) {
            try {
              recentIds = JSON.parse(rawLocal);
            } catch (e) {
              recentIds = [];
            }
          }
        }

        const movieById = new Map(moviesList.map((m) => [m.id, m]));
        const recentItems = recentIds
          .map((id) => movieById.get(id))
          .filter(Boolean);

        setRecentlyViewed(recentItems);
      } catch (error) {
        console.error('Error fetching home screen data:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchHomeData();

    return () => {
      isMounted = false;
    };
  }, [user]);

  // Auto-advance spotlight hero carousel
  const nextHeroSlide = useCallback(() => {
    if (heroMovies.length <= 1) return;
    setActiveHeroIndex((prev) => (prev + 1) % heroMovies.length);
  }, [heroMovies.length]);

  const prevHeroSlide = useCallback(() => {
    if (heroMovies.length <= 1) return;
    setActiveHeroIndex(
      (prev) => (prev - 1 + heroMovies.length) % heroMovies.length
    );
  }, [heroMovies.length]);

  useEffect(() => {
    if (heroMovies.length <= 1) return;
    heroTimerRef.current = setInterval(nextHeroSlide, 5500);
    return () => clearInterval(heroTimerRef.current);
  }, [heroMovies.length, nextHeroSlide, activeHeroIndex]);

  // Handle touch swipes for Hero Carousel
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches[0].clientX;
    clearInterval(heroTimerRef.current);
  };

  const handleTouchEnd = (e) => {
    touchEndXRef.current = e.changedTouches[0].clientX;
    const diff = touchStartXRef.current - touchEndXRef.current;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        nextHeroSlide();
      } else {
        prevHeroSlide();
      }
    }
  };

  const handleSelectMovie = (movie) => {
    addToRecentlyViewed(user, movie.id);
    navigate(`/movie/${movie.id}`);
  };

  const handleWatchNow = (movie) => {
    addToRecentlyViewed(user, movie.id);
    navigate(`/watch/${movie.id}`);
  };

  // Toggle user watchlist (cross-device Firebase synced)
  const handleToggleWatchlist = async (movie, e) => {
    e?.stopPropagation();
    if (!user) {
      alert('Please log in to add to your Watchlist.');
      return;
    }

    const isAlreadySaved = watchlistIds.has(movie.id);
    const updated = new Set(watchlistIds);

    if (isAlreadySaved) {
      updated.delete(movie.id);
      setWatchlistIds(updated);
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'saved_videos', movie.id));
      } catch (err) {
        console.error('Error removing from watchlist:', err);
      }
    } else {
      updated.add(movie.id);
      setWatchlistIds(updated);
      try {
        await setDoc(doc(db, 'users', user.uid, 'saved_videos', movie.id), {
          id: movie.id,
          title: movie.title || 'Untitled',
          poster: movie.poster || movie.img || '',
          category: movie.category || movie.catagory || 'Movie',
          rating: movie.rating || '8.5',
          collection: 'movies',
          savedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error('Error adding to watchlist:', err);
      }
    }
  };

  // Curated category rows
  const categoriesInOrder = [];
  movies.forEach((m) => {
    const raw = m.category || m.catagory || '';
    raw.split(',').forEach((c) => {
      const trimmed = c.trim();
      if (trimmed && !categoriesInOrder.includes(trimmed)) {
        categoriesInOrder.push(trimmed);
      }
    });
  });

  const currentHero = heroMovies[activeHeroIndex] || heroMovies[0];

  // Filtered movies if user clicks quick filter pill
  const filteredFeedMovies =
    selectedFilter === 'All'
      ? movies
      : selectedFilter === 'Trending'
      ? [...movies].sort(
          (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)
        )
      : movies.filter((m) => {
          const raw = (m.category || m.catagory || m.genre || '').toLowerCase();
          return raw.includes(selectedFilter.toLowerCase());
        });

  // Top 10 blockbusters for the Netflix-style stylized numbered row
  const top10Movies = [...movies]
    .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))
    .slice(0, 10);

  // Widescreen Spotlight Premiere (3rd or 4th movie in catalog)
  const widescreenSpotlight =
    movies.length > 2
      ? movies.find((m) => m.id !== currentHero?.id) || movies[1]
      : null;

  if (loading) {
    return (
      <div className="space-y-6 pb-24 px-4 pt-2 bg-black min-h-screen text-white">
        {/* Hero Shimmer */}
        <div className="relative w-full h-[440px] rounded-3xl overflow-hidden bg-neutral-900 shadow-2xl">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />
          <div className="absolute bottom-6 left-4 right-4 space-y-3">
            <div className="h-4 w-28 bg-neutral-800 rounded-md animate-pulse" />
            <div className="h-8 w-56 bg-neutral-800 rounded-xl animate-pulse" />
            <div className="h-3 w-40 bg-neutral-800 rounded-full animate-pulse" />
            <div className="flex gap-2 pt-2">
              <div className="h-11 flex-1 bg-neutral-800 rounded-xl animate-pulse" />
              <div className="h-11 w-11 bg-neutral-800 rounded-xl animate-pulse" />
              <div className="h-11 w-11 bg-neutral-800 rounded-xl animate-pulse" />
            </div>
          </div>
        </div>

        {/* Filter Pills Shimmer */}
        <div className="flex gap-2 overflow-hidden py-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-8 w-20 bg-neutral-900 rounded-xl animate-pulse shrink-0"
            />
          ))}
        </div>

        {/* Rows Shimmer */}
        {[0, 1].map((r) => (
          <div key={r} className="space-y-3">
            <div className="h-4 w-36 bg-neutral-800 rounded-lg animate-pulse" />
            <div className="flex gap-3 overflow-hidden">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex-none w-32 space-y-2">
                  <div className="aspect-[2/3] rounded-2xl bg-neutral-900 animate-pulse" />
                  <div className="h-3 w-24 bg-neutral-800 rounded-full animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ))}
        <style>{`@keyframes shimmer { 100% { transform: translateX(100%); } }`}</style>
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-24 bg-black text-white min-h-screen">
      {/* ============================================================== */}
      {/* 1. CINEMATIC HERO SPOTLIGHT CAROUSEL                         */}
      {/* ============================================================== */}
      {currentHero && (
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative w-full h-[470px] sm:h-[500px] overflow-hidden bg-neutral-950 group select-none shadow-2xl"
        >
          {/* Ambient blurred backdrop for atmospheric glow */}
          <img
            src={currentHero.poster || currentHero.img}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-35 saturate-150 transition-all duration-700 pointer-events-none"
          />

          {/* Crisp foreground poster */}
          <img
            key={currentHero.id}
            src={currentHero.poster || currentHero.img}
            alt={currentHero.title}
            className="relative w-full h-full object-cover object-center scale-100 transition-all duration-700 ease-out"
          />

          {/* Film-grain and cinematic lighting scrims */}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-transparent h-28" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(220,38,38,0.35),transparent_65%)] pointer-events-none" />

          {/* Hero Content Overlay */}
          <div className="absolute inset-x-0 bottom-0 px-4 pb-4 space-y-3">
            {/* Tag / Badge */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.2em] text-red-500 uppercase bg-red-600/15 border border-red-500/35 backdrop-blur-md px-2.5 py-1 rounded-lg shadow-lg">
                <Flame className="w-3 h-3 text-red-500 fill-red-500/20" />
                <span>
                  {activeHeroIndex === 0
                    ? '#1 IN MOVIES TODAY'
                    : currentHero.featured
                    ? 'FEATURED BLOCKBUSTER'
                    : 'FLIXO SPOTLIGHT'}
                </span>
              </span>

              {currentHero.rating && (
                <span className="flex items-center gap-1 text-[10px] text-amber-400 font-black bg-amber-500/15 border border-amber-500/30 backdrop-blur-md px-2 py-1 rounded-lg">
                  <Star className="w-3 h-3 fill-amber-400" />
                  {currentHero.rating}
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="text-[32px] sm:text-[36px] leading-[1.05] font-black text-white uppercase tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] truncate">
              {currentHero.title}
            </h1>

            {/* Meta tags */}
            <div className="flex items-center gap-2 text-[11px] text-neutral-300 font-semibold flex-wrap">
              {currentHero.year && (
                <span className="text-neutral-400">{currentHero.year}</span>
              )}
              <span className="bg-white/10 px-1.5 py-0.5 rounded text-[10px] border border-white/15 uppercase tracking-wide font-bold">
                {currentHero.category || currentHero.catagory || 'Action'}
              </span>
              <span className="bg-red-600/20 text-red-400 border border-red-600/30 px-1.5 py-0.5 rounded text-[9px] font-black tracking-widest uppercase">
                4K UHD
              </span>
              <span className="text-neutral-400 text-[10px]">
                {currentHero.duration || '2h 15m'}
              </span>
            </div>

            {/* Synopsis */}
            <p className="text-xs text-neutral-300 line-clamp-2 leading-relaxed max-w-md drop-shadow-md">
              {currentHero.description ||
                'Experience world-class streaming in high fidelity exclusively on Flixo.'}
            </p>

            {/* Action CTA Buttons */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                onClick={() => handleWatchNow(currentHero)}
                className="flex-1 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 text-xs shadow-[0_8px_25px_-4px_rgba(220,38,38,0.7)] active:scale-95 transition-all cursor-pointer group"
              >
                <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                </div>
                <span className="tracking-wider uppercase text-[11px]">
                  Watch Now
                </span>
              </button>

              {/* Watchlist toggle button */}
              <button
                onClick={(e) => handleToggleWatchlist(currentHero, e)}
                title="Add to Watchlist"
                className={`p-3.5 rounded-2xl border backdrop-blur-md active:scale-90 transition-all cursor-pointer ${
                  watchlistIds.has(currentHero.id)
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 shadow-lg shadow-emerald-950/40'
                    : 'bg-neutral-900/80 hover:bg-neutral-800 border-neutral-700/60 text-white hover:text-white'
                }`}
              >
                {watchlistIds.has(currentHero.id) ? (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                )}
              </button>

              {/* Info Details button */}
              <button
                onClick={() => handleSelectMovie(currentHero)}
                title="View Details"
                className="bg-neutral-900/80 hover:bg-neutral-800 text-white p-3.5 rounded-2xl border border-neutral-700/60 backdrop-blur-md active:scale-90 transition-all cursor-pointer"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>

            {/* Slide Indicators / Dots */}
            {heroMovies.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-2">
                {heroMovies.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveHeroIndex(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      activeHeroIndex === idx
                        ? 'w-7 bg-red-600 shadow-[0_0_10px_rgba(220,38,38,0.8)]'
                        : 'w-1.5 bg-white/30 hover:bg-white/60'
                    }`}
                    aria-label={`Go to slide ${idx + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. QUICK EXPLORE / CATEGORY FILTER PILLS                     */}
      {/* ============================================================== */}
      <div className="px-4">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth">
          {QUICK_FILTERS.map((cat) => {
            const isActive = selectedFilter === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedFilter(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/60 ring-1 ring-red-500/50'
                    : 'bg-neutral-900/80 border border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
              >
                {cat === 'All'
                  ? '✨ All'
                  : cat === 'Trending'
                  ? '🔥 Trending'
                  : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* When a specific filter is selected, show targeted feed */}
      {selectedFilter !== 'All' ? (
        <div className="px-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-white tracking-wide flex items-center gap-2">
              <span className="w-1.5 h-4 bg-red-600 rounded-full inline-block" />
              <span>{selectedFilter} Titles</span>
            </h2>
            <span className="text-[11px] text-neutral-400 font-bold">
              {filteredFeedMovies.length} Titles
            </span>
          </div>

          {filteredFeedMovies.length === 0 ? (
            <div className="text-center py-16 bg-neutral-900/40 rounded-3xl border border-neutral-800/60 space-y-2">
              <p className="text-xs text-neutral-400 font-semibold">
                No titles matching "{selectedFilter}"
              </p>
              <button
                onClick={() => setSelectedFilter('All')}
                className="text-xs text-red-500 font-bold hover:underline"
              >
                Reset to All Movies
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredFeedMovies.map((movie) => (
                <MoviePosterCard
                  key={movie.id}
                  movie={movie}
                  onSelect={handleSelectMovie}
                  onWatch={handleWatchNow}
                  isSaved={watchlistIds.has(movie.id)}
                  onToggleSave={(e) => handleToggleWatchlist(movie, e)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ============================================================== */
        /* DEFAULT CURATED OTT HOMEPAGE SECTIONS                          */
        /* ============================================================== */
        <>
          {/* ============================================================== */}
          {/* 3. CONTINUE WATCHING (Dynamic from Recently Viewed)            */}
          {/* ============================================================== */}
          {recentlyViewed.length > 0 && (
            <div className="px-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-white tracking-wide flex items-center gap-2">
                  <Clock className="w-4 h-4 text-red-500" />
                  <span>Continue Watching</span>
                </h2>
                <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">
                  Jump Back In
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 scroll-smooth">
                {recentlyViewed.map((movie, idx) => (
                  <div
                    key={movie.id}
                    onClick={() => handleWatchNow(movie)}
                    className="flex-none w-48 sm:w-56 cursor-pointer group transition-all duration-300 active:scale-95"
                  >
                    <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800 group-hover:border-red-600/60 shadow-lg">
                      <img
                        src={movie.poster || movie.img}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />

                      {/* Play overlay button */}
                      <div className="absolute inset-0 flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                        <div className="p-3 bg-red-600 rounded-full text-white shadow-xl shadow-red-950 group-hover:scale-110 transition-transform">
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </div>
                      </div>

                      {/* Simulated playback progress bar */}
                      <div className="absolute bottom-0 inset-x-0 h-1 bg-neutral-800">
                        <div
                          className="h-full bg-gradient-to-r from-red-600 to-red-500 rounded-r-full"
                          style={{
                            width: `${Math.min(90, Math.max(25, 45 + idx * 15))}%`,
                          }}
                        />
                      </div>

                      {/* Resume Badge */}
                      <span className="absolute top-2 left-2 bg-black/75 backdrop-blur-md text-[9px] font-black text-white px-2 py-0.5 rounded-md border border-white/10">
                        Resume
                      </span>
                    </div>

                    <div className="mt-2 px-1">
                      <h3 className="text-xs font-bold text-neutral-100 group-hover:text-red-500 transition-colors truncate">
                        {movie.title}
                      </h3>
                      <p className="text-[10px] text-neutral-500 capitalize">
                        {movie.category || movie.catagory || 'Movie'} •{' '}
                        {movie.duration || '2h 10m'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 4. NETFLIX-STYLE TOP 10 BLOCKBUSTERS IN FLIXO TODAY            */}
          {/* ============================================================== */}
          {top10Movies.length > 0 && (
            <div className="px-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-white tracking-wide flex items-center gap-2">
                    <Flame className="w-4 h-4 text-red-500 fill-red-500/20" />
                    <span>Top 10 in Flixo Today</span>
                  </h2>
                  <p className="text-[10px] text-neutral-400 mt-0.5">
                    Most watched blockbusters across the network
                  </p>
                </div>
                <button
                  onClick={() => navigate('/movies')}
                  className="text-[11px] font-bold text-red-500 flex items-center gap-0.5 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <span>See All</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex gap-4 overflow-x-auto no-scrollbar pb-3 scroll-smooth pt-1">
                {top10Movies.map((movie, index) => {
                  const rankNumber = index + 1;
                  return (
                    <div
                      key={movie.id}
                      onClick={() => handleSelectMovie(movie)}
                      className="flex-none flex items-end cursor-pointer group active:scale-95 transition-all"
                    >
                      {/* Stylized Giant Stroke Number */}
                      <span
                        className="font-black text-transparent select-none leading-none -mr-4 z-0 pointer-events-none transition-transform duration-300 group-hover:scale-105"
                        style={{
                          fontSize: '5.2rem',
                          WebkitTextStroke: '2.5px rgba(239, 68, 68, 0.85)',
                          textShadow: '0 0 20px rgba(220, 38, 38, 0.4)',
                          fontFamily: 'system-ui, sans-serif',
                        }}
                      >
                        {rankNumber}
                      </span>

                      {/* Poster Card overlapping the number */}
                      <div className="relative w-32 aspect-[2/3] rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800 group-hover:border-red-600/70 shadow-2xl z-10">
                        <img
                          src={movie.poster || movie.img}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <div className="p-2.5 bg-red-600 rounded-full text-white shadow-xl shadow-red-950">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </div>

                        {/* Rating Badge */}
                        {movie.rating && (
                          <span className="absolute top-2 right-2 bg-black/80 backdrop-blur-md text-[9px] font-black text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-amber-400" />
                            {movie.rating}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 5. SPOTLIGHT PREMIERE WIDESCREEN BANNER (Mid-Feed Break)       */}
          {/* ============================================================== */}
          {widescreenSpotlight && (
            <div className="px-4">
              <div
                onClick={() => handleWatchNow(widescreenSpotlight)}
                className="relative w-full h-52 sm:h-60 rounded-3xl overflow-hidden bg-neutral-900 border border-neutral-800/80 cursor-pointer group shadow-2xl shadow-red-950/20 active:scale-[0.98] transition-all"
              >
                <img
                  src={widescreenSpotlight.poster || widescreenSpotlight.img}
                  alt={widescreenSpotlight.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black via-black/60 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_left,rgba(220,38,38,0.3),transparent_70%)]" />

                <div className="absolute inset-0 p-5 flex flex-col justify-end max-w-xs space-y-1.5">
                  <span className="text-[9px] font-black tracking-[0.2em] text-red-500 uppercase flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-red-500" />
                    <span>Flixo Premiere Feature</span>
                  </span>

                  <h3 className="text-xl font-black text-white uppercase tracking-tight truncate leading-tight drop-shadow-md">
                    {widescreenSpotlight.title}
                  </h3>

                  <p className="text-[11px] text-neutral-300 line-clamp-2 leading-relaxed">
                    {widescreenSpotlight.description ||
                      'Stream with crystal clear HDR color fidelity and immersive audio surround.'}
                  </p>

                  <div className="flex items-center gap-2 pt-1.5">
                    <button className="bg-red-600 hover:bg-red-500 text-white text-[11px] font-black py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-lg shadow-red-950 cursor-pointer">
                      <Play className="w-3 h-3 fill-white" />
                      <span>Play Feature</span>
                    </button>
                    {widescreenSpotlight.rating && (
                      <span className="text-[10px] text-amber-400 font-bold flex items-center gap-1 bg-black/60 backdrop-blur-md px-2 py-1 rounded-lg border border-amber-500/20">
                        <Star className="w-3 h-3 fill-amber-400" />
                        {widescreenSpotlight.rating}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 6. ALL MOVIES ROW                                              */}
          {/* ============================================================== */}
          {movies.length > 0 && (
            <MovieRow
              title="All Blockbusters"
              accent="🎬"
              subtitle="Complete streaming library"
              movies={movies}
              onSelect={handleSelectMovie}
              watchlistIds={watchlistIds}
              onToggleSave={handleToggleWatchlist}
            />
          )}

          {/* ============================================================== */}
          {/* 7. DYNAMIC CATEGORY ROWS                                       */}
          {/* ============================================================== */}
          {categoriesInOrder.map((category) => {
            const { title, accent } = getCategoryMeta(category);
            const categoryMovies = movies.filter((m) => {
              const raw = (m.category || m.catagory || m.genre || '').toLowerCase();
              return raw.includes(category.toLowerCase());
            });
            if (categoryMovies.length === 0) return null;

            return (
              <MovieRow
                key={category}
                title={title}
                accent={accent}
                movies={categoryMovies}
                onSelect={handleSelectMovie}
                watchlistIds={watchlistIds}
                onToggleSave={handleToggleWatchlist}
                onSeeAll={() =>
                  navigate(`/movies?category=${encodeURIComponent(category)}`)
                }
              />
            );
          })}

          {/* ============================================================== */}
          {/* 8. EXPLORE BY MOOD & GENRE (Visual Gradient Tiles)             */}
          {/* ============================================================== */}
          <div className="px-4 space-y-3 pt-2">
            <div>
              <h2 className="text-sm font-black text-white tracking-wide flex items-center gap-2">
                <Compass className="w-4 h-4 text-red-500" />
                <span>Explore by Mood & Genre</span>
              </h2>
              <p className="text-[10px] text-neutral-400 mt-0.5">
                Find exactly what matches your mood today
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {GENRE_DISCOVERY_TILES.map((tile) => {
                const IconComponent = tile.icon;
                return (
                  <div
                    key={tile.name}
                    onClick={() =>
                      navigate(`/movies?category=${encodeURIComponent(tile.name)}`)
                    }
                    className={`relative p-3.5 rounded-2xl bg-gradient-to-br ${tile.grad} border border-white/10 cursor-pointer shadow-lg active:scale-95 transition-all overflow-hidden group`}
                  >
                    <div className="relative z-10 space-y-1">
                      <div className="w-7 h-7 rounded-lg bg-black/30 backdrop-blur-md flex items-center justify-center border border-white/15">
                        <IconComponent className="w-4 h-4 text-white" />
                      </div>
                      <h3 className="text-xs font-black text-white uppercase tracking-wider pt-1">
                        {tile.name}
                      </h3>
                      <p className="text-[9px] text-white/70 font-medium">
                        {tile.tagline}
                      </p>
                    </div>

                    <div className="absolute right-2 bottom-2 text-white/20 group-hover:text-white/40 group-hover:scale-110 transition-all duration-300">
                      <ChevronRight className="w-5 h-5" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ==============================================================
// HORIZONTAL MOVIE ROW COMPONENT WITH WATCHLIST & HOVER PLAY
// ==============================================================
const MovieRow = ({
  title,
  accent,
  subtitle,
  movies,
  onSelect,
  watchlistIds,
  onToggleSave,
  onSeeAll,
}) => {
  const navigate = useNavigate();

  return (
    <div className="px-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-black text-white tracking-wide flex items-center gap-2">
            <span>{accent}</span>
            <span>{title}</span>
          </h2>
          {subtitle && (
            <p className="text-[10px] text-neutral-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        {onSeeAll && (
          <button
            onClick={onSeeAll}
            className="text-[11px] font-bold text-red-500 hover:text-red-400 flex items-center gap-0.5 transition-colors cursor-pointer"
          >
            <span>See All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 scroll-smooth">
        {movies.map((movie) => {
          const isSaved = watchlistIds?.has(movie.id);
          return (
            <div
              key={movie.id}
              onClick={() => onSelect(movie)}
              className="flex-none w-32 sm:w-36 cursor-pointer group transition-all duration-300 active:scale-95"
            >
              <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800/80 group-hover:border-red-600/70 shadow-md">
                <img
                  src={movie.poster || movie.img}
                  alt={movie.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />

                {/* Rating badge */}
                {movie.rating && (
                  <span className="absolute top-2 right-2 bg-black/75 backdrop-blur-md text-[9px] font-black text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5">
                    <Star className="w-2.5 h-2.5 fill-amber-400" />
                    {movie.rating}
                  </span>
                )}

                {/* Quality badge */}
                <span className="absolute bottom-2 left-2 bg-black/75 backdrop-blur-md text-[8px] font-black text-neutral-300 px-1.5 py-0.5 rounded border border-white/10 uppercase tracking-widest">
                  HD
                </span>

                {/* Hover / Active play overlay */}
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="p-2.5 bg-red-600 rounded-full text-white shadow-xl shadow-red-950">
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  </div>
                </div>
              </div>

              <div className="mt-2 space-y-0.5">
                <p className="text-xs font-bold text-neutral-200 group-hover:text-red-500 transition-colors truncate">
                  {movie.title}
                </p>
                <div className="flex items-center justify-between text-[10px] text-neutral-500 font-medium">
                  <span className="truncate uppercase tracking-wider">
                    {movie.category || movie.catagory || 'Movie'}
                  </span>
                  {movie.year && <span>{movie.year}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==============================================================
// POSTER CARD COMPONENT (Used in Filtered Grid)
// ==============================================================
const MoviePosterCard = ({
  movie,
  onSelect,
  onWatch,
  isSaved,
  onToggleSave,
}) => {
  return (
    <div
      onClick={() => onSelect(movie)}
      className="group relative flex flex-col cursor-pointer active:scale-95 transition-transform"
    >
      <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800 shadow-md group-hover:border-red-600/60">
        <img
          src={movie.poster || movie.img}
          alt={movie.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {movie.rating && (
          <span className="absolute top-2 right-2 bg-black/75 backdrop-blur-md text-[9px] font-bold text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5">
            <Star className="w-2.5 h-2.5 fill-amber-400" />
            {movie.rating}
          </span>
        )}

        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <div className="p-2.5 bg-red-600 rounded-full text-white shadow-lg shadow-red-950">
            <Play className="w-4 h-4 fill-white ml-0.5" />
          </div>
        </div>
      </div>

      <p className="text-xs font-bold text-neutral-200 mt-2 truncate group-hover:text-red-500 transition-colors">
        {movie.title}
      </p>
      <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-medium truncate">
        {movie.category || movie.catagory || 'Movie'}
      </p>
    </div>
  );
};

export default Home;