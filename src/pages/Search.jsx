import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../context/AuthContext';
import { Search as SearchIcon, ArrowLeft, X, Loader2, Star, Flame } from 'lucide-react';

const Search = () => {
  const navigate = useNavigate();
  const { is18Plus } = useAuth();
  const inputRef = useRef(null);
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Autofocus the input as soon as the page opens
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Fetch everything searchable once, then filter client-side as the user
  // types. Movies are always included; 18+ content is only pulled in (and
  // therefore only ever shown/searchable) when the user has that category
  // enabled in Profile settings.
  useEffect(() => {
    const fetchSearchableContent = async () => {
      try {
        setLoading(true);

        const moviesSnap = await getDocs(collection(db, 'movies'));
        const movieItems = moviesSnap.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          collection: 'movies',
        }));

        let adultItems = [];
        if (is18Plus) {
          const adultSnap = await getDocs(collection(db, 'adult_videos'));
          adultItems = adultSnap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
            collection: 'adult_videos',
          }));
        }

        setAllItems([...movieItems, ...adultItems]);
      } catch (error) {
        console.error('Error fetching searchable content:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSearchableContent();
  }, [is18Plus]);

  // Filter by title (and star/category as a secondary match) whenever the
  // query changes. Kept client-side since the catalog is already fetched.
  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    return allItems.filter((item) => {
      const title = (item.title || '').toLowerCase();
      const category = (item.category || '').toLowerCase();
      const star = (item.star || '').toLowerCase();
      return title.includes(trimmed) || category.includes(trimmed) || star.includes(trimmed);
    });
  }, [query, allItems]);

  const handleSelect = (item) => {
    navigate(`/movie/${item.id}`);
  };

  return (
    <div className="min-h-screen bg-black text-white px-4 py-4 space-y-5 pb-24">
      {/* Header with back button + search input */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="p-2 bg-neutral-900/80 border border-neutral-800 rounded-full text-white active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="relative flex-1 flex items-center">
          <SearchIcon className="w-4 h-4 text-neutral-400 absolute left-4 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, genres, stars..."
            className="w-full bg-neutral-900/80 border border-neutral-800 rounded-xl py-3 pl-11 pr-10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 text-neutral-400 hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content states: loading catalog, empty query, no matches, results grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-neutral-400 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-red-600" />
          <span className="text-xs font-semibold tracking-wider">Loading catalog...</span>
        </div>
      ) : !query.trim() ? (
        <div className="text-center py-16 text-neutral-500 text-xs">
          Start typing to search {allItems.length} titles.
        </div>
      ) : results.length === 0 ? (
        <div className="text-center py-16 bg-neutral-900/40 rounded-2xl border border-neutral-800/60 space-y-2">
          <SearchIcon className="w-8 h-8 text-neutral-600 mx-auto" />
          <p className="text-xs text-neutral-400">No results for "{query}"</p>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="text-[11px] text-neutral-500 font-semibold px-1">
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </p>

          <div className="space-y-2">
            {results.map((item) => (
              <div
                key={`${item.collection}-${item.id}`}
                onClick={() => handleSelect(item)}
                className="flex items-center gap-3 bg-neutral-900/60 hover:bg-neutral-800/80 border border-neutral-800 p-2.5 rounded-2xl cursor-pointer active:scale-95 transition-all"
              >
                <img
                  src={item.poster || item.img}
                  alt={item.title}
                  className="w-14 h-20 object-cover rounded-lg bg-neutral-950 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white truncate">{item.title}</h3>
                  <p className="text-[10px] text-neutral-400 truncate mt-0.5">
                    {item.star || item.category || 'Flixo Title'}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    {item.rating && (
                      <span className="flex items-center gap-0.5 text-[10px] text-amber-400 font-bold">
                        <Star className="w-3 h-3 fill-amber-400" /> {item.rating}
                      </span>
                    )}
                    {item.collection === 'adult_videos' && (
                      <span className="flex items-center gap-0.5 text-[10px] text-red-500 font-bold">
                        <Flame className="w-3 h-3" /> 18+
                      </span>
                    )}
                    {item.year && (
                      <span className="text-[10px] text-neutral-500">{item.year}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Search;