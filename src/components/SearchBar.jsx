import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { Search as SearchIcon, X, Star, ThumbsUp, Grid, Video, Tv, Loader2 } from 'lucide-react';

// Helper function to format likes/views cleanly
const formatCount = (count) => {
  if (!count && count !== 0) return '0';
  if (typeof count === 'string' && /[kKmMbB]/.test(count)) return count;

  const num = Number(count);
  if (isNaN(num)) return '0';

  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  return num.toString();
};

const SearchBar = ({ autoFocus = false, onNavigate }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [catalog, setCatalog] = useState({
    videos: [],
    categories: [],
    pornstars: [],
    channels: [],
  });
  const [loading, setLoading] = useState(false);

  // Check if current route is within the 18+ Adult Zone
  const isAdultZone = 
    location.pathname === '/18+' || 
    location.pathname.startsWith('/pornstar') || 
    location.pathname.startsWith('/channel') ||
    location.pathname.startsWith('/category');

  // Fetch collections depending on whether user is in Adult Zone or Mainstream Movies
  useEffect(() => {
    let isMounted = true;

    const fetchCatalogData = async () => {
      try {
        setLoading(true);

        if (isAdultZone) {
          // Fetch videos, categories, pornstars, and channels simultaneously
          const [vSnap, catSnap, starsSnap, chSnap] = await Promise.all([
            getDocs(collection(db, 'adult_videos')),
            getDocs(collection(db, 'adult_categories')),
            getDocs(collection(db, 'pornstars')),
            getDocs(collection(db, 'channels')),
          ]);

          if (isMounted) {
            setCatalog({
              videos: vSnap.docs.map((doc) => ({ id: doc.id, type: 'video', ...doc.data() })),
              categories: catSnap.docs.map((doc) => ({ id: doc.id, type: 'category', ...doc.data() })),
              pornstars: starsSnap.docs.map((doc) => ({ id: doc.id, type: 'pornstar', ...doc.data() })),
              channels: chSnap.docs.map((doc) => ({ id: doc.id, type: 'channel', ...doc.data() })),
            });
          }
        } else {
          // Fetch mainstream movies and movie categories simultaneously
          const [moviesSnap, catSnap] = await Promise.all([
            getDocs(collection(db, 'movies')),
            getDocs(collection(db, 'movie_categories')),
          ]);
          if (isMounted) {
            const moviesList = moviesSnap.docs.map((doc) => ({ id: doc.id, type: 'video', ...doc.data() }));

            const catMap = new Map();
            catSnap.docs.forEach((doc) => {
              const data = doc.data();
              const name = data.name || doc.id;
              if (name) {
                catMap.set(name.toLowerCase(), { id: doc.id, type: 'category', ...data, name });
              }
            });

            moviesList.forEach((m) => {
              const raw = m.category || m.catagory || m.genre || '';
              raw.split(',').forEach((c) => {
                const name = c.trim();
                if (name && !catMap.has(name.toLowerCase())) {
                  catMap.set(name.toLowerCase(), {
                    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                    name,
                    type: 'category',
                    img: m.poster || m.img,
                  });
                }
              });
            });

            setCatalog({
              videos: moviesList,
              categories: Array.from(catMap.values()),
              pornstars: [],
              channels: [],
            });
          }
        }
      } catch (error) {
        console.error('Error fetching searchable catalog:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchCatalogData();

    return () => {
      isMounted = false;
    };
  }, [isAdultZone]);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Filter matching results across all 4 categories
  const filteredResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return { videos: [], categories: [], pornstars: [], channels: [], total: 0 };

    const matchingVideos = catalog.videos.filter((item) => {
      const title = (item.title || '').toLowerCase();
      const cat = (item.category || item.catagory || '').toLowerCase();
      const star = (item.star || '').toLowerCase();
      return title.includes(trimmed) || cat.includes(trimmed) || star.includes(trimmed);
    }).slice(0, 4);

    const matchingCategories = catalog.categories.filter((item) => {
      const name = (item.name || '').toLowerCase();
      return name.includes(trimmed);
    }).slice(0, 3);

    const matchingPornstars = catalog.pornstars.filter((item) => {
      const name = (item.name || '').toLowerCase();
      return name.includes(trimmed);
    }).slice(0, 3);

    const matchingChannels = catalog.channels.filter((item) => {
      const name = (item.name || '').toLowerCase();
      return name.includes(trimmed);
    }).slice(0, 3);

    const total = 
      matchingVideos.length + 
      matchingCategories.length + 
      matchingPornstars.length + 
      matchingChannels.length;

    return {
      videos: matchingVideos,
      categories: matchingCategories,
      pornstars: matchingPornstars,
      channels: matchingChannels,
      total,
    };
  }, [query, catalog]);

  const showDropdown = isFocused && query.trim().length > 0;

  const handleSelect = (item) => {
    setQuery('');
    setIsFocused(false);

    if (item.type === 'category') {
      if (isAdultZone) {
        navigate(`/category/${item.id}`);
      } else {
        navigate(`/movies?category=${encodeURIComponent(item.name || item.id)}`);
      }
    } else if (item.type === 'pornstar') {
      navigate(`/pornstar/${item.id}`);
    } else if (item.type === 'channel') {
      navigate(`/channel/${item.id}`);
    } else {
      navigate(`/watch/${item.id}`);
    }

    onNavigate?.();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    setIsFocused(false);
    onNavigate?.();
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <SearchIcon className="w-4 h-4 text-red-500 absolute left-4 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setIsFocused(true)}
          placeholder={
            isAdultZone 
              ? "Search videos, categories, stars, channels..." 
              : "Search movies, web series..."
          }
          className={`w-full bg-neutral-900/90 border rounded-xl py-3 pl-11 pr-10 text-xs text-white placeholder-neutral-500 focus:outline-none transition-all ${
            isFocused ? 'border-red-600 ring-1 ring-red-600' : 'border-neutral-800'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-4 text-neutral-400 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </form>

      {/* Grouped suggestions dropdown */}
      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden z-50 max-h-[75vh] overflow-y-auto no-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-neutral-400">
              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
              <span className="text-xs">Searching catalog...</span>
            </div>
          ) : filteredResults.total === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-500">
              No results for "{query}" in {isAdultZone ? 'Adult Zone' : 'Movies'}
            </div>
          ) : (
            <div className="divide-y divide-neutral-800/80">

              {/* 1. Categories Results */}
              {filteredResults.categories.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                    <Grid className="w-3 h-3" />
                    <span>Categories ({filteredResults.categories.length})</span>
                  </div>
                  {filteredResults.categories.map((cat) => (
                    <div
                      key={cat.id}
                      onClick={() => handleSelect(cat)}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-neutral-800/70 cursor-pointer transition-all active:scale-[0.98]"
                    >
                      <img
                        src={cat.img || cat.poster}
                        alt={cat.name}
                        className="w-10 h-10 object-cover rounded-xl bg-neutral-950 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{cat.name}</h4>
                        <p className="text-[10px] text-neutral-400">Category Tag</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 2. Pornstars Results */}
              {filteredResults.pornstars.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                    <Star className="w-3 h-3" />
                    <span>Stars ({filteredResults.pornstars.length})</span>
                  </div>
                  {filteredResults.pornstars.map((star) => (
                    <div
                      key={star.id}
                      onClick={() => handleSelect(star)}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-neutral-800/70 cursor-pointer transition-all active:scale-[0.98]"
                    >
                      <img
                        src={star.img}
                        alt={star.name}
                        className="w-10 h-10 object-cover rounded-full bg-neutral-950 shrink-0 border border-neutral-700"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{star.name}</h4>
                        <div className="flex items-center gap-2 text-[10px] text-neutral-400 mt-0.5">
                          <span className="text-amber-400 font-bold">★ {star.rating || '8.9'}</span>
                          <span>•</span>
                          <span>{formatCount(star.viewsCount || star.views)} views</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 3. Channels Results */}
              {filteredResults.channels.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                    <Tv className="w-3 h-3" />
                    <span>Channels ({filteredResults.channels.length})</span>
                  </div>
                  {filteredResults.channels.map((ch) => (
                    <div
                      key={ch.id}
                      onClick={() => handleSelect(ch)}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-neutral-800/70 cursor-pointer transition-all active:scale-[0.98]"
                    >
                      <img
                        src={ch.logo || ch.banner}
                        alt={ch.name}
                        className="w-10 h-10 object-cover rounded-xl bg-neutral-950 shrink-0 border border-neutral-700"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{ch.name}</h4>
                        <p className="text-[10px] text-red-400 font-bold">
                          {formatCount(ch.subscribersCount || ch.subscribers)} Subscribers
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 4. Videos Results */}
              {filteredResults.videos.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                    <Video className="w-3 h-3" />
                    <span>Videos ({filteredResults.videos.length})</span>
                  </div>
                  {filteredResults.videos.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleSelect(item)}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-neutral-800/70 cursor-pointer transition-all active:scale-[0.98]"
                    >
                      <img
                        src={item.poster || item.img}
                        alt={item.title}
                        className="w-12 h-14 object-cover rounded-lg bg-neutral-950 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{item.title}</h4>
                        <div className="flex items-center gap-2 mt-1">
                          {item.rating && (
                            <span className="flex items-center gap-0.5 text-[10px] text-amber-400 font-bold">
                              <Star className="w-3 h-3 fill-amber-400" /> {item.rating}
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-[10px] text-red-500 font-bold">
                            <ThumbsUp className="w-3 h-3 fill-red-500/20" />
                            {formatCount(item.likes)}
                          </span>
                          <span className="text-[10px] text-neutral-500 truncate">
                            {item.star || item.category || item.catagory || ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleSubmit}
                className="w-full text-center text-[11px] font-bold text-red-500 py-2.5 hover:bg-neutral-800/70 cursor-pointer transition-all border-t border-neutral-800/80"
              >
                See all results for "{query}"
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchBar;