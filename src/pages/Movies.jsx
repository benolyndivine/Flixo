import React, { useState, useEffect, useMemo } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Play,
  Star,
  SlidersHorizontal,
  Search,
  X,
  Flame,
  Sparkles,
  Info,
  ArrowUpDown,
  Film,
} from 'lucide-react';

const defaultMovieCategories = [
  'All',
  'Action',
  'Sci-Fi',
  'Thriller',
  'Horror',
  'Drama',
  'Comedy',
];

const CATEGORY_ICONS = {
  All: '✨',
  Action: '💥',
  'Sci-Fi': '🚀',
  Thriller: '⚡',
  Horror: '🎃',
  Drama: '🎭',
  Comedy: '😂',
  Romance: '💕',
  Animation: '🎨',
};

const Movies = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [movies, setMovies] = useState([]);
  const [categories, setCategories] = useState(defaultMovieCategories);
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('category') || 'All';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [sortBy, setSortBy] = useState('featured'); // 'featured', 'rating', 'newest', 'title'
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMoviesAndCategories = async () => {
      try {
        const [moviesSnap, catSnap] = await Promise.allSettled([
          getDocs(collection(db, 'movies')),
          getDocs(collection(db, 'movie_categories')),
        ]);

        const movieList =
          moviesSnap.status === 'fulfilled'
            ? moviesSnap.value.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
            : [];
        setMovies(movieList);

        const customCats = [];
        if (catSnap.status === 'fulfilled') {
          catSnap.value.forEach((d) => {
            const n = d.data().name;
            if (n && !customCats.includes(n)) customCats.push(n);
          });
        }

        movieList.forEach((m) => {
          const rawCat = m.category || m.catagory || m.genre || '';
          rawCat.split(',').forEach((g) => {
            const trimmed = g.trim();
            if (trimmed && !customCats.includes(trimmed)) customCats.push(trimmed);
          });
        });

        const currentUrlCat =
          new URLSearchParams(location.search).get('category') ||
          location.state?.category;
        if (currentUrlCat && !customCats.includes(currentUrlCat)) {
          customCats.push(currentUrlCat);
        }

        if (customCats.length > 0) {
          setCategories(
            Array.from(
              new Set(['All', ...defaultMovieCategories.slice(1), ...customCats])
            )
          );
        }
      } catch (error) {
        console.error('Error fetching movies:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchMoviesAndCategories();
  }, [location.search, location.state]);

  // Sync with URL query parameter
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const catFromUrl = params.get('category') || location.state?.category;
    if (catFromUrl) {
      setSelectedCategory(catFromUrl);
    } else {
      setSelectedCategory('All');
    }
  }, [location.search, location.state]);

  // Filter & sort movies
  const displayedMovies = useMemo(() => {
    let result = [...movies];

    // Filter by selected category
    if (selectedCategory !== 'All') {
      result = result.filter((movie) => {
        const rawCategory =
          movie.category || movie.catagory || movie.genre || '';
        const genreList = rawCategory
          .split(',')
          .map((g) => g.trim().toLowerCase());
        return genreList.includes(selectedCategory.toLowerCase());
      });
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((m) => {
        const title = (m.title || '').toLowerCase();
        const cat = (m.category || m.catagory || m.genre || '').toLowerCase();
        const star = (m.star || '').toLowerCase();
        return title.includes(q) || cat.includes(q) || star.includes(q);
      });
    }

    // Sort movies
    if (sortBy === 'rating') {
      result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    } else if (sortBy === 'title') {
      result.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'newest') {
      result.sort(
        (a, b) =>
          new Date(b.createdAt || b.uploadedAt || 0) -
          new Date(a.createdAt || a.uploadedAt || 0)
      );
    }

    return result;
  }, [movies, selectedCategory, searchQuery, sortBy]);

  // Featured spotlight movie
  const spotlightMovie = useMemo(() => {
    if (movies.length === 0) return null;
    return movies.find((m) => m.featured) || movies[0];
  }, [movies]);

  if (loading) {
    return (
      <div className="px-4 py-4 space-y-5 pb-24 bg-black min-h-screen text-white">
        <div className="h-7 w-36 bg-neutral-800 rounded-xl animate-pulse" />
        <div className="flex gap-2 overflow-hidden py-1">
          {categories.slice(0, 5).map((c) => (
            <div
              key={c}
              className="h-9 w-20 bg-neutral-900 rounded-xl animate-pulse shrink-0"
            />
          ))}
        </div>
        <div className="h-56 w-full bg-neutral-900 rounded-3xl overflow-hidden relative shadow-2xl">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-[2/3] rounded-2xl bg-neutral-900 animate-pulse" />
              <div className="h-3 w-3/4 bg-neutral-800 rounded-full animate-pulse" />
              <div className="h-2.5 w-1/2 bg-neutral-800/60 rounded-full animate-pulse" />
            </div>
          ))}
        </div>
        <style>{`@keyframes shimmer { 100% { transform: translateX(100%); } }`}</style>
      </div>
    );
  }

  return (
    <div className="px-4 py-4 space-y-5 pb-24 bg-black min-h-screen text-white">
      {/* ============================================================== */}
      {/* 1. HEADER & UTILITIES                                          */}
      {/* ============================================================== */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-white tracking-tight uppercase">
              Movies
            </h1>
            <span className="text-[10px] font-black uppercase tracking-wider text-red-500 bg-red-600/15 border border-red-500/30 px-2 py-0.5 rounded-md">
              Cinema Hub
            </span>
          </div>
          <p className="text-[11px] text-neutral-400 mt-0.5 font-medium">
            Stream Hollywood, regional & exclusive originals
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick search toggle */}
          <button
            onClick={() => setShowSearch(!showSearch)}
            className={`p-2.5 rounded-xl border transition-all active:scale-95 cursor-pointer ${
              showSearch || searchQuery
                ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
            title="Search Movies"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Sort / Filter toggle */}
          <button
            onClick={() => setShowSortMenu(!showSortMenu)}
            className={`p-2.5 rounded-xl border transition-all active:scale-95 cursor-pointer ${
              showSortMenu || sortBy !== 'featured'
                ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
            title="Sort Titles"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search Input Bar (Expandable) */}
      {showSearch && (
        <div className="relative flex items-center animate-in fade-in duration-200">
          <Search className="w-4 h-4 text-red-500 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search movie title, star, or genre..."
            className="w-full bg-neutral-900/90 border border-neutral-800 focus:border-red-600 rounded-2xl py-2.5 pl-10 pr-10 text-xs text-white placeholder-neutral-500 focus:outline-none transition-all shadow-inner"
            autoFocus
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Sort Menu Tray */}
      {showSortMenu && (
        <div className="p-3 bg-neutral-900/90 border border-neutral-800 rounded-2xl space-y-2 animate-in fade-in duration-200 shadow-xl">
          <div className="flex items-center justify-between text-xs font-bold text-neutral-300 pb-1 border-b border-neutral-800">
            <span className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-red-500" />
              <span>Sort Movies By</span>
            </span>
            <button
              onClick={() => setShowSortMenu(false)}
              className="text-[10px] text-neutral-500 hover:text-neutral-300"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { id: 'featured', label: 'Default / Featured', icon: Sparkles },
              { id: 'rating', label: 'Highest Rated ★', icon: Star },
              { id: 'newest', label: 'Recently Added', icon: Flame },
              { id: 'title', label: 'Alphabetical (A-Z)', icon: Film },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setSortBy(opt.id);
                  setShowSortMenu(false);
                }}
                className={`flex items-center gap-2 p-2 rounded-xl text-[11px] font-bold transition-all text-left cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-red-600 text-white shadow-md'
                    : 'bg-neutral-800/60 text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
              >
                <opt.icon className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. CATEGORY PILLS SLIDER                                       */}
      {/* ============================================================== */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth">
        {categories.map((cat) => {
          const isActive = selectedCategory === cat;
          const icon = CATEGORY_ICONS[cat] || '🎬';
          return (
            <button
              key={cat}
              onClick={() => {
                setSelectedCategory(cat);
                if (cat === 'All') {
                  navigate('/movies', { replace: true });
                } else {
                  navigate(`/movies?category=${encodeURIComponent(cat)}`, {
                    replace: true,
                  });
                }
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/60 ring-1 ring-red-500/50'
                  : 'bg-neutral-900 border border-neutral-800/80 text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
            >
              <span>{icon}</span>
              <span>{cat}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* 3. CINEMATIC SPOTLIGHT HERO CARD                               */}
      {/* ============================================================== */}
      {spotlightMovie && selectedCategory === 'All' && !searchQuery && (
        <div
          onClick={() => navigate(`/watch/${spotlightMovie.id}`)}
          className="relative w-full h-56 sm:h-64 rounded-3xl overflow-hidden bg-neutral-950 border border-neutral-800/80 cursor-pointer group shadow-2xl active:scale-[0.99] transition-all"
        >
          {/* Ambient blurred backdrop */}
          <img
            src={spotlightMovie.poster || spotlightMovie.img}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-40 saturate-150 transition-all pointer-events-none"
          />

          {/* Sharp foreground art */}
          <img
            src={spotlightMovie.poster || spotlightMovie.img}
            alt={spotlightMovie.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
          />

          {/* Gradients */}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(220,38,38,0.35),transparent_65%)]" />

          {/* Hero details */}
          <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black tracking-[0.2em] text-red-500 uppercase bg-red-600/20 border border-red-500/35 px-2 py-0.5 rounded-md backdrop-blur-md">
                🔥 SPOTLIGHT BLOCKBUSTER
              </span>
              <span className="text-[9px] font-black uppercase tracking-wider text-neutral-300 bg-white/10 px-2 py-0.5 rounded-md border border-white/15">
                4K UHD
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight truncate drop-shadow-lg leading-tight">
              {spotlightMovie.title}
            </h2>

            <div className="flex items-center gap-2 text-xs">
              {spotlightMovie.rating && (
                <span className="text-[10px] text-amber-400 font-black flex items-center gap-0.5 bg-amber-500/15 px-2 py-0.5 rounded-md border border-amber-500/30">
                  <Star className="w-3 h-3 fill-amber-400" />
                  {spotlightMovie.rating}
                </span>
              )}
              <span className="text-[10px] text-neutral-300 bg-white/10 px-2 py-0.5 rounded-md border border-white/15 uppercase font-bold tracking-wide">
                {spotlightMovie.category || spotlightMovie.catagory || 'Action'}
              </span>
              {spotlightMovie.year && (
                <span className="text-[10px] text-neutral-400 font-semibold">
                  {spotlightMovie.year}
                </span>
              )}
            </div>

            {/* CTAs */}
            <div className="flex items-center gap-2 pt-1">
              <button className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black text-xs py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-lg shadow-red-950 active:scale-95 cursor-pointer">
                <Play className="w-3.5 h-3.5 fill-white" />
                <span className="tracking-wide uppercase text-[10px]">
                  Watch Movie
                </span>
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/movie/${spotlightMovie.id}`);
                }}
                className="bg-neutral-900/80 hover:bg-neutral-800 text-white p-2.5 rounded-xl border border-neutral-700/60 backdrop-blur-md active:scale-90 transition-all cursor-pointer"
                title="Movie Details"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. MOVIES CATALOG GRID SECTION                                 */}
      {/* ============================================================== */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-red-600 rounded-full inline-block" />
            <h2 className="text-sm font-black text-white tracking-wide uppercase">
              {searchQuery
                ? `Search: "${searchQuery}"`
                : selectedCategory === 'All'
                ? 'All Blockbusters'
                : `${selectedCategory} Titles`}
            </h2>
          </div>
          <span className="text-[10px] text-neutral-400 font-bold bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded-md">
            {displayedMovies.length} Titles
          </span>
        </div>

        {displayedMovies.length === 0 ? (
          <div className="text-center py-16 bg-neutral-900/40 rounded-3xl border border-neutral-800/60 space-y-2">
            <Film className="w-8 h-8 text-neutral-600 mx-auto" />
            <p className="text-xs text-neutral-300 font-bold">
              No movies found matching your selection.
            </p>
            <p className="text-[10px] text-neutral-500">
              Try selecting a different genre or clear your search term.
            </p>
            {(searchQuery || selectedCategory !== 'All') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  navigate('/movies', { replace: true });
                }}
                className="text-xs font-bold text-red-500 hover:underline pt-2 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {displayedMovies.map((movie) => (
              <div
                key={movie.id}
                onClick={() => navigate(`/watch/${movie.id}`)}
                className="group relative flex flex-col cursor-pointer active:scale-95 transition-all duration-300"
              >
                {/* Poster container */}
                <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-neutral-950 border border-neutral-800/80 group-hover:border-red-600/70 shadow-lg group-hover:shadow-red-950/40">
                  <img
                    src={movie.poster || movie.img}
                    alt={movie.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  {/* Rating pill */}
                  {movie.rating && (
                    <span className="absolute top-2 right-2 bg-black/80 backdrop-blur-md text-[9px] font-black text-amber-400 px-1.5 py-0.5 rounded-md border border-amber-500/30 flex items-center gap-0.5 shadow-md">
                      <Star className="w-2.5 h-2.5 fill-amber-400" />
                      {movie.rating}
                    </span>
                  )}

                  {/* Quality label */}
                  <span className="absolute top-2 left-2 bg-black/80 backdrop-blur-md text-[8px] font-black text-white px-1.5 py-0.5 rounded border border-white/10 uppercase tracking-widest">
                    HD
                  </span>

                  {/* Play overlay button on hover */}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="p-3 bg-red-600 rounded-full text-white shadow-xl shadow-red-950 group-hover:scale-110 transition-transform">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </div>
                  </div>
                </div>

                {/* Movie info */}
                <div className="mt-2 space-y-0.5 px-0.5">
                  <p className="text-xs font-bold text-neutral-100 group-hover:text-red-500 transition-colors truncate">
                    {movie.title}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-neutral-500 font-medium">
                    <span className="truncate uppercase tracking-wider">
                      {movie.category || movie.catagory || 'Movie'}
                    </span>
                    {movie.year && (
                      <span className="text-neutral-400 font-semibold">
                        {movie.year}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Movies;