import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase/firebase';
import { collection, getDocs, doc, updateDoc } from 'firebase/firestore';
import { 
  ArrowLeft, Film, Video, Edit3, Save, Loader2, CheckCircle2, Search, Star, Clock, Layers, ChevronDown, Check 
} from 'lucide-react';

const EditMedia = () => {
  const navigate = useNavigate();
  const [activeCollection, setActiveCollection] = useState('movies'); // 'movies' or 'adult_videos'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);

  // Dynamic Category Options State
  const [movieCategoryOptions, setMovieCategoryOptions] = useState([
    'Action', 'Sci-Fi', 'Thriller', 'Horror', 'Comedy', 'Drama', 'Romance', 'Animation', 'Adventure'
  ]);
  const [adultCategoryOptions, setAdultCategoryOptions] = useState([
    'Saree Sex', 'Desi', 'South Indian', 'College Romance', 'Bhabhi', 'Uncensored'
  ]);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const categoryDropdownRef = useRef(null);

  // Edit Form State
  const [formData, setFormData] = useState({
    title: '',
    category: '',
    rating: '',
    star: '',
    duration: '',
    channel: '',
    poster: '',
    videoUrl_480p: '',
    videoUrl_720p: '',
    videoUrl_1080p: '',
  });

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const fetchCategoryOptions = async () => {
      try {
        const [adultCatSnap, adultVidSnap, movieCatSnap, movieVidSnap] = await Promise.allSettled([
          getDocs(collection(db, 'adult_categories')),
          getDocs(collection(db, 'adult_videos')),
          getDocs(collection(db, 'movie_categories')),
          getDocs(collection(db, 'movies')),
        ]);

        const adultCats = [];
        if (adultCatSnap.status === 'fulfilled') {
          adultCatSnap.value.forEach((d) => {
            const n = d.data().name;
            if (n && !adultCats.includes(n)) adultCats.push(n);
          });
        }
        if (adultVidSnap.status === 'fulfilled') {
          adultVidSnap.value.forEach((d) => {
            const n = (d.data().category || d.data().catagory || '').trim();
            if (n && !adultCats.includes(n)) adultCats.push(n);
          });
        }
        if (adultCats.length > 0) {
          setAdultCategoryOptions((prev) => Array.from(new Set([...prev, ...adultCats])));
        }

        const movieCats = [];
        if (movieCatSnap.status === 'fulfilled') {
          movieCatSnap.value.forEach((d) => {
            const n = d.data().name;
            if (n && !movieCats.includes(n)) movieCats.push(n);
          });
        }
        if (movieVidSnap.status === 'fulfilled') {
          movieVidSnap.value.forEach((d) => {
            const n = (d.data().category || d.data().catagory || '').trim();
            if (n && !movieCats.includes(n)) movieCats.push(n);
          });
        }
        if (movieCats.length > 0) {
          setMovieCategoryOptions((prev) => Array.from(new Set([...prev, ...movieCats])));
        }
      } catch (e) {
        console.warn('Could not fetch categories in EditMedia:', e);
      }
    };

    fetchCategoryOptions();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(e.target)) {
        setIsCategoryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    fetchItems(activeCollection);
    setSelectedItem(null);
  }, [activeCollection]);

  const fetchItems = async (colName) => {
    try {
      setLoading(true);
      const querySnapshot = await getDocs(collection(db, colName));
      const fetched = [];
      querySnapshot.forEach((docSnap) => {
        fetched.push({ id: docSnap.id, ...docSnap.data() });
      });
      setItems(fetched);
    } catch (error) {
      console.error('Error fetching collection:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectItem = (item) => {
    setSelectedItem(item);
    setFormData({
      title: item.title || '',
      category: item.category || '',
      rating: item.rating || '',
      star: item.star || '',
      duration: item.duration || '',
      channel: item.channel || '',
      poster: item.poster || '',
      videoUrl_480p: item.videoUrl_480p || '',
      videoUrl_720p: item.videoUrl_720p || '',
      videoUrl_1080p: item.videoUrl_1080p || '',
    });
    setSuccessMsg('');
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;

    try {
      setSaving(true);
      setSuccessMsg('');

      const docRef = doc(db, activeCollection, selectedItem.id);
      await updateDoc(docRef, {
        title: formData.title.trim(),
        category: formData.category.trim(),
        rating: formData.rating.trim(),
        star: formData.star.trim(),
        duration: formData.duration.trim(),
        ...(activeCollection === 'adult_videos' && { channel: (formData.channel || '').trim() }),
        poster: formData.poster.trim(),
        videoUrl_480p: formData.videoUrl_480p.trim(),
        videoUrl_720p: formData.videoUrl_720p.trim(),
        videoUrl_1080p: formData.videoUrl_1080p.trim(),
      });

      setSuccessMsg('Record updated successfully!');
      fetchItems(activeCollection);
    } catch (error) {
      console.error('Error updating document:', error);
      alert('Failed to update record.');
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = items.filter((item) =>
    (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.id || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentCategoryOptions = activeCollection === 'movies' ? movieCategoryOptions : adultCategoryOptions;
  const filteredCategoryOptions = currentCategoryOptions.filter((cat) =>
    cat.toLowerCase().includes(categorySearchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-black text-white px-4 py-6 pb-28 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/profile')}
            className="p-2 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 rounded-full cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div>
            <h1 className="text-base font-black uppercase tracking-wider">Media Editor Hub</h1>
            <p className="text-[10px] text-neutral-400">Edit and update all movie & adult video details</p>
          </div>
        </div>
      </div>

      {/* Collection Switcher */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveCollection('movies')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeCollection === 'movies'
              ? 'bg-red-600 text-white shadow-lg shadow-red-950/40'
              : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Movies</span>
        </button>

        <button
          onClick={() => setActiveCollection('adult_videos')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeCollection === 'adult_videos'
              ? 'bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-950/40'
              : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>Adult Videos</span>
        </button>
      </div>

      {selectedItem ? (
        <form onSubmit={handleUpdateSubmit} className="bg-neutral-900/80 border border-neutral-800 rounded-3xl p-4 space-y-4 shadow-xl animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-red-500 flex items-center gap-1.5">
              <Edit3 className="w-4 h-4" />
              <span>Editing: {selectedItem.title}</span>
            </h2>
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="text-xs text-neutral-400 hover:text-white underline cursor-pointer"
            >
              Back to List
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Title</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="relative" ref={categoryDropdownRef}>
                <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center justify-between">
                  <span>Category</span>
                  <span className="text-[9px] text-neutral-500 font-normal">Select or type</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) => {
                      setFormData({ ...formData, category: e.target.value });
                      setCategorySearchQuery(e.target.value);
                      setIsCategoryDropdownOpen(true);
                    }}
                    onFocus={() => {
                      setCategorySearchQuery('');
                      setIsCategoryDropdownOpen(true);
                    }}
                    placeholder="Category name"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-3 pr-8 py-2 text-xs text-white outline-none focus:border-red-600 transition-colors"
                  />
                  <ChevronDown
                    onClick={() => setIsCategoryDropdownOpen((prev) => !prev)}
                    className={`w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer transition-transform ${isCategoryDropdownOpen ? 'rotate-180' : ''}`}
                  />
                </div>

                {isCategoryDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-48 overflow-y-auto no-scrollbar p-1 space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                    {categorySearchQuery.trim() && !filteredCategoryOptions.some((c) => c.toLowerCase() === categorySearchQuery.trim().toLowerCase()) && (
                      <div
                        onClick={() => {
                          setFormData({ ...formData, category: categorySearchQuery.trim() });
                          setIsCategoryDropdownOpen(false);
                        }}
                        className="px-3 py-2 rounded-xl text-xs cursor-pointer text-red-400 hover:bg-neutral-800 font-bold flex items-center gap-1.5 border-b border-neutral-800/80 mb-1"
                      >
                        <span>+ Use "{categorySearchQuery.trim()}"</span>
                      </div>
                    )}
                    {filteredCategoryOptions.length === 0 && !categorySearchQuery.trim() ? (
                      <div className="px-3 py-2 text-[11px] text-neutral-500 text-center">No categories found</div>
                    ) : (
                      filteredCategoryOptions.map((cat) => {
                        const isSelected = (formData.category || '').toLowerCase() === cat.toLowerCase();
                        return (
                          <div
                            key={cat}
                            onClick={() => {
                              setFormData({ ...formData, category: cat });
                              setIsCategoryDropdownOpen(false);
                            }}
                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-neutral-800 text-white font-bold'
                                : 'text-neutral-300 hover:bg-neutral-800/60 hover:text-white'
                            }`}
                          >
                            <span>{cat}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-red-500" />}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Rating</label>
                <input
                  type="text"
                  value={formData.rating}
                  onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600"
                />
              </div>
            </div>

            {activeCollection === 'adult_videos' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Featured Star</label>
                    <input
                      type="text"
                      value={formData.star}
                      onChange={(e) => setFormData({ ...formData, star: e.target.value })}
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Duration</label>
                    <input
                      type="text"
                      value={formData.duration}
                      onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Channel / Studio Name</label>
                  <input
                    type="text"
                    value={formData.channel || ''}
                    onChange={(e) => setFormData({ ...formData, channel: e.target.value })}
                    placeholder="Channel / studio name"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Poster / Thumbnail URL</label>
              <input
                type="text"
                value={formData.poster}
                onChange={(e) => setFormData({ ...formData, poster: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-600 font-mono"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-800">
              <p className="text-[10px] font-bold text-neutral-400 uppercase">Video Stream URLs (S3 Links)</p>
              <div>
                <label className="block text-[9px] text-neutral-500 mb-0.5">480p Stream URL</label>
                <input
                  type="text"
                  value={formData.videoUrl_480p}
                  onChange={(e) => setFormData({ ...formData, videoUrl_480p: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[9px] text-neutral-500 mb-0.5">720p HD Stream URL</label>
                <input
                  type="text"
                  value={formData.videoUrl_720p}
                  onChange={(e) => setFormData({ ...formData, videoUrl_720p: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[9px] text-neutral-500 mb-0.5">1080p Full HD Stream URL</label>
                <input
                  type="text"
                  value={formData.videoUrl_1080p}
                  onChange={(e) => setFormData({ ...formData, videoUrl_1080p: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                />
              </div>
            </div>

            {successMsg && (
              <div className="flex items-center gap-2 p-2.5 bg-emerald-950/30 border border-emerald-800/40 rounded-xl text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl text-xs font-bold shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50 mt-4"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving Changes...' : 'Save Updated Details'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeCollection.replace('_', ' ')} to edit...`}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white outline-none focus:border-red-600 transition-colors"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-neutral-400 text-xs gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-red-500" />
              <span>Loading records...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-12 text-neutral-500 text-xs">
              No records found.
            </div>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleSelectItem(item)}
                  className="flex items-center justify-between p-3 bg-neutral-900/60 border border-neutral-800 rounded-2xl hover:border-red-600/50 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.poster || 'https://images.unsplash.com/photo-1485846234645-a62644f84728'}
                      alt=""
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-neutral-800"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate group-hover:text-red-500 transition-colors">
                        {item.title || 'Untitled'}
                      </p>
                      <p className="text-[10px] text-neutral-400 capitalize">
                        {item.category || 'General'} • ⭐ {item.rating || 'N/A'}
                      </p>
                    </div>
                  </div>
                  <Edit3 className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EditMedia;