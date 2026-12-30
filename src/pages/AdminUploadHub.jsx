import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase/firebase';
import { collection, getDocs, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { uploadFileToS3WithProgress } from '../utils/s3Client';
import { useUpload } from '../context/UploadContext';
import { worldCountries } from '../data/countriesData';
import {
  Film, Grid, Star, Tv, Video, ArrowLeft, Upload, Loader2, CheckCircle2,
  Image as ImageIcon, FileVideo, Layers, Trash2, AlertCircle, Hash, Flag,
  Sparkles, Radio, ChevronDown, Check, Search, Layout, XCircle, Globe, Clock
} from 'lucide-react';

const S3_BUCKET_NAME = "flixo-media-storage-2026"; // Replace with your exact S3 bucket name

const TAB_THEME = {
  movies: {
    label: 'Movies', icon: Film, accentHex: '#E63950',
    grad: 'from-red-600 to-red-700', panelGrad: 'from-neutral-900 to-neutral-950',
    chip: 'bg-red-600/15 border-red-700/40 text-red-400',
    ring: 'focus:border-red-600', tabActive: 'bg-red-600 shadow-red-950/40',
    tagline: 'Cinema release',
  },
  adult_videos: {
    label: 'Adult Videos', icon: Video, accentHex: '#D946EF',
    grad: 'from-fuchsia-600 to-purple-700', panelGrad: 'from-neutral-900 to-fuchsia-950/30',
    chip: 'bg-fuchsia-600/15 border-fuchsia-700/40 text-fuchsia-400',
    ring: 'focus:border-fuchsia-500', tabActive: 'bg-fuchsia-600 shadow-fuchsia-950/40',
    tagline: 'Video drop',
  },
  pornstars: {
    label: 'Pornstars', icon: Star, accentHex: '#D4AF37',
    grad: 'from-amber-500 to-yellow-600', panelGrad: 'from-neutral-900 to-amber-950/20',
    chip: 'bg-amber-500/15 border-amber-600/40 text-amber-400',
    ring: 'focus:border-amber-500', tabActive: 'bg-amber-500 shadow-amber-950/40',
    tagline: 'Talent card',
  },
  adult_categories: {
    label: 'Categories', icon: Grid, accentHex: '#22D3EE',
    grad: 'from-cyan-500 to-teal-600', panelGrad: 'from-neutral-900 to-cyan-950/20',
    chip: 'bg-cyan-500/15 border-cyan-600/40 text-cyan-400',
    ring: 'focus:border-cyan-500', tabActive: 'bg-cyan-500 shadow-cyan-950/40',
    tagline: 'Category tile',
  },
  channels: {
    label: 'Channels', icon: Tv, accentHex: '#38BDF8',
    grad: 'from-sky-500 to-blue-700', panelGrad: 'from-neutral-900 to-sky-950/20',
    chip: 'bg-sky-500/15 border-sky-600/40 text-sky-400',
    ring: 'focus:border-sky-500', tabActive: 'bg-sky-500 shadow-sky-950/40',
    tagline: 'Broadcast channel',
  },
  delete_hub: {
    label: 'Delete Manager', icon: Trash2, accentHex: '#94A3B8',
    grad: 'from-slate-600 to-slate-700', panelGrad: 'from-neutral-900 to-neutral-950',
    chip: 'bg-slate-500/15 border-slate-600/40 text-slate-400',
    ring: 'focus:border-slate-500', tabActive: 'bg-slate-600 shadow-slate-950/40',
    tagline: 'Housekeeping',
  },
};

const tabs = Object.keys(TAB_THEME).map((id) => ({ id, label: TAB_THEME[id].label, icon: TAB_THEME[id].icon }));

const deleteHubOptions = [
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'adult_videos', label: 'Adult Videos', icon: Video },
  { id: 'pornstars', label: 'Pornstars', icon: Star },
  { id: 'adult_categories', label: 'Adult Categories', icon: Grid },
  { id: 'movie_categories', label: 'Movie Categories', icon: Grid },
  { id: 'channels', label: 'Channels', icon: Tv },
];

const slugify = (str) =>
  (str || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const formatDuration = (totalSeconds) => {
  if (isNaN(totalSeconds) || totalSeconds <= 0) return '10:00';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const cleanFileNameToTitle = (fileName) => {
  if (!fileName) return '';
  let nameWithoutExt = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
  nameWithoutExt = nameWithoutExt
    .replace(/[\(\[\{]?\b(480p|720p|1080p|2160p|4k|hd|hq|uncensored)\b[\)\]\}]?/gi, '')
    .replace(/[_\.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  
  if (!nameWithoutExt.toLowerCase().startsWith('x ')) {
    nameWithoutExt = `X ${nameWithoutExt}`;
  }
  return nameWithoutExt;
};

const AdminUploadHub = () => {
  const navigate = useNavigate();
  const { startUpload, updateProgress, finishUpload } = useUpload();
  const [activeTab, setActiveTab] = useState('movies');
  const theme = TAB_THEME[activeTab];

  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Deletion Manager States
  const [deleteItems, setDeleteItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [deleteTargetTab, setDeleteTargetTab] = useState('movies');
  const [deleteSearchQuery, setDeleteSearchQuery] = useState('');
  const [brokenDeleteImageIds, setBrokenDeleteImageIds] = useState({});
  const [isDeleteComboOpen, setIsDeleteComboOpen] = useState(false);
  const deleteComboRef = useRef(null);

  // Category & Star Lists
  const [movieCategories, setMovieCategories] = useState([
    'Action', 'Sci-Fi', 'Thriller', 'Horror', 'Comedy', 'Drama', 'Romance', 'Animation', 'Adventure'
  ]);
  const [adultCategories, setAdultCategories] = useState([
    'Saree Sex', 'Desi', 'South Indian', 'College Romance', 'Bhabhi', 'Uncensored'
  ]);
  const [existingStars, setExistingStars] = useState([]);
  const [existingChannels, setExistingChannels] = useState([]); // [{ id, name }]

  // Combobox States
  const [isComboboxOpen, setIsComboboxOpen] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const comboboxRef = useRef(null);

  const [isStarDropdownOpen, setIsStarDropdownOpen] = useState(false);
  const starDropdownRef = useRef(null);

  const [isChannelDropdownOpen, setIsChannelDropdownOpen] = useState(false);
  const channelDropdownRef = useRef(null);

  const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);
  const countryDropdownRef = useRef(null);

  // Form States Per Tab
  const [moviesForm, setMoviesForm] = useState({ title: '', category: 'Action', rating: '8.5' });
  const [moviesFiles, setMoviesFiles] = useState({ poster: null, v480: null, v720: null, v1080: null });

  const [adultForm, setAdultForm] = useState({ title: '', category: 'Saree Sex', star: '', channel: '', channelId: '', duration: '10:00', rating: '8.5' });
  const [adultFiles, setAdultFiles] = useState({ poster: null, v480: null, v720: null, v1080: null });

  const [pornstarsForm, setPornstarsForm] = useState({ name: '', flag: 'IN', rank: '1', rating: '8.5' });
  const [pornstarsFiles, setPornstarsFiles] = useState({ poster: null });

  const [categoriesForm, setCategoriesForm] = useState({ name: '', targetType: 'adult_categories' });
  const [categoriesFiles, setCategoriesFiles] = useState({ poster: null });

  // Channels form state updated with optional fields
  const [channelsForm, setChannelsForm] = useState({ name: '', description: '', channelCategory: 'Official Studio', websiteUrl: '' });
  const [channelsFiles, setChannelsFiles] = useState({ logo: null, banner: null });

  const getActivePosterFile = () => {
    if (activeTab === 'movies') return moviesFiles.poster;
    if (activeTab === 'adult_videos') return adultFiles.poster;
    if (activeTab === 'pornstars') return pornstarsFiles.poster;
    if (activeTab === 'adult_categories') return categoriesFiles.poster;
    if (activeTab === 'channels') return channelsFiles.logo;
    return null;
  };

  const [posterPreviewUrl, setPosterPreviewUrl] = useState(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target)) {
        setIsComboboxOpen(false);
      }
      if (deleteComboRef.current && !deleteComboRef.current.contains(event.target)) {
        setIsDeleteComboOpen(false);
      }
      if (starDropdownRef.current && !starDropdownRef.current.contains(event.target)) {
        setIsStarDropdownOpen(false);
      }
      if (channelDropdownRef.current && !channelDropdownRef.current.contains(event.target)) {
        setIsChannelDropdownOpen(false);
      }
      if (countryDropdownRef.current && !countryDropdownRef.current.contains(event.target)) {
        setIsCountryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const file = getActivePosterFile();
    if (!file) {
      setPosterPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPosterPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [activeTab, moviesFiles.poster, adultFiles.poster, pornstarsFiles.poster, categoriesFiles.poster, channelsFiles.logo]);

  useEffect(() => {
    if (!channelsFiles.banner) {
      setBannerPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(channelsFiles.banner);
    setBannerPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [channelsFiles.banner]);

  useEffect(() => {
    if (activeTab === 'delete_hub') {
      fetchItemsForDeletion(deleteTargetTab);
      setDeleteSearchQuery('');
    }
  }, [activeTab, deleteTargetTab]);

  useEffect(() => {
    const fetchStars = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'pornstars'));
        const stars = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.name && !stars.includes(data.name)) {
            stars.push(data.name);
          }
        });
        setExistingStars(stars);
      } catch (err) {
        console.warn('Could not fetch existing pornstars list.', err);
      }
    };
    fetchStars();
  }, []);

  useEffect(() => {
    const fetchChannelList = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'channels'));
        const list = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.name) list.push({ id: docSnap.id, name: data.name });
        });
        setExistingChannels(list);
      } catch (err) {
        console.warn('Could not fetch existing channels list.', err);
      }
    };
    fetchChannelList();
  }, []);

  const fetchItemsForDeletion = async (collectionName) => {
    try {
      setLoadingItems(true);
      const querySnapshot = await getDocs(collection(db, collectionName));
      const items = [];
      querySnapshot.forEach((document) => {
        items.push({ id: document.id, ...document.data() });
      });
      setDeleteItems(items);
    } catch (error) {
      console.error('Error fetching items for deletion:', error);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleDeleteItem = async (collectionName, id, titleName) => {
    if (!window.confirm(`Are you sure you want to delete "${titleName || 'this item'}" from Firebase?`)) {
      return;
    }

    try {
      await deleteDoc(doc(db, collectionName, id));
      setDeleteItems(deleteItems.filter(item => item.id !== id));
    } catch (error) {
      console.error('Error deleting document:', error);
      alert('Failed to delete item.');
    }
  };

  useEffect(() => {
    const fetchAllCategories = async () => {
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
          setAdultCategories((prev) => Array.from(new Set([...prev, ...adultCats])));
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
          setMovieCategories((prev) => Array.from(new Set([...prev, ...movieCats])));
        }
      } catch (err) {
        console.warn('Could not fetch dynamic categories.', err);
      }
    };
    fetchAllCategories();
  }, []);

  useEffect(() => {
    setErrorMsg('');
    setSuccess(false);
    setIsComboboxOpen(false);
    setIsStarDropdownOpen(false);
    setIsChannelDropdownOpen(false);
    setIsCountryDropdownOpen(false);
    setCategorySearchQuery('');
  }, [activeTab]);

  const handleVideoFileChange = (e, resolutionKey) => {
    const file = e.target.files[0];
    if (!file) return;

    if (activeTab === 'movies') {
      setMoviesFiles((prev) => ({ ...prev, [resolutionKey]: file }));
      if (!moviesForm.title) {
        setMoviesForm((prev) => ({ ...prev, title: cleanFileNameToTitle(file.name) }));
      }
    } else if (activeTab === 'adult_videos') {
      setAdultFiles((prev) => ({ ...prev, [resolutionKey]: file }));
      if (!adultForm.title) {
        setAdultForm((prev) => ({ ...prev, title: cleanFileNameToTitle(file.name) }));
      }

      const videoElement = document.createElement('video');
      videoElement.preload = 'metadata';
      videoElement.onloadedmetadata = () => {
        window.URL.revokeObjectURL(videoElement.src);
        const durationStr = formatDuration(videoElement.duration);
        setAdultForm((prev) => ({ ...prev, duration: durationStr }));
      };
      videoElement.src = URL.createObjectURL(file);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setUploading(true);
      setSuccess(false);

      let assetName = 'Media Upload';
      if (activeTab === 'movies') assetName = moviesForm.title;
      if (activeTab === 'adult_videos') assetName = adultForm.title;
      if (activeTab === 'pornstars') assetName = pornstarsForm.name;
      if (activeTab === 'adult_categories') assetName = categoriesForm.name;
      if (activeTab === 'channels') assetName = channelsForm.name;

      startUpload(assetName, activeTab);

      let posterUrl = '';
      const posterFile = getActivePosterFile();
      if (posterFile) {
        setStatusMessage('Uploading image to AWS S3…');
        posterUrl = await uploadFileToS3WithProgress(posterFile, S3_BUCKET_NAME, 'posters', (loaded, total) => {
          updateProgress(loaded, total);
        });
      }

      let bannerUrl = '';
      if (activeTab === 'channels' && channelsFiles.banner) {
        setStatusMessage('Uploading channel banner to AWS S3…');
        bannerUrl = await uploadFileToS3WithProgress(channelsFiles.banner, S3_BUCKET_NAME, 'banners', (loaded, total) => {
          updateProgress(loaded, total);
        });
      }

      let url480 = '';
      let url720 = '';
      let url1080 = '';

      if (activeTab === 'movies' || activeTab === 'adult_videos') {
        const files = activeTab === 'movies' ? moviesFiles : adultFiles;
        if (files.v480) {
          setStatusMessage('Uploading 480p video stream…');
          url480 = await uploadFileToS3WithProgress(files.v480, S3_BUCKET_NAME, 'videos/480p', (loaded, total) => {
            updateProgress(loaded, total);
          });
        }
        if (files.v720) {
          setStatusMessage('Uploading 720p HD video stream…');
          url720 = await uploadFileToS3WithProgress(files.v720, S3_BUCKET_NAME, 'videos/720p', (loaded, total) => {
            updateProgress(loaded, total);
          });
        }
        if (files.v1080) {
          setStatusMessage('Uploading 1080p Full HD video stream…');
          url1080 = await uploadFileToS3WithProgress(files.v1080, S3_BUCKET_NAME, 'videos/1080p', (loaded, total) => {
            updateProgress(loaded, total);
          });
        }
      }

      setStatusMessage(`Saving record to Firebase database (${activeTab})…`);

      let payload = { createdAt: new Date().toISOString(), viewsCount: 0, likes: 0 };
      let docKeySource = '';

      if (activeTab === 'movies') {
        docKeySource = moviesForm.title;
        payload = {
          title: moviesForm.title.trim(),
          poster: posterUrl || 'https://images.unsplash.com/photo-1485846234645-a62644f84728',
          category: moviesForm.category,
          rating: moviesForm.rating,
          videoUrl_480p: url480,
          videoUrl_720p: url720,
          videoUrl_1080p: url1080,
          ...payload
        };
      } else if (activeTab === 'adult_videos') {
        docKeySource = adultForm.title;
        const enteredChannel = adultForm.channel.trim();
        let targetChannelId = adultForm.channelId || '';

        if (enteredChannel) {
          const matchedCh = existingChannels.find(
            (c) => c.name.trim().toLowerCase() === enteredChannel.toLowerCase()
          );
          if (matchedCh) {
            targetChannelId = matchedCh.id;
          } else if (!targetChannelId) {
            try {
              const newChannelRef = doc(collection(db, 'channels'));
              await setDoc(newChannelRef, {
                name: enteredChannel,
                description: `${enteredChannel} official studio catalog on Flixo.`,
                logo: posterUrl || 'https://images.unsplash.com/photo-1578632767115-351597cf2477',
                banner: posterUrl || 'https://images.unsplash.com/photo-1578632767115-351597cf2477',
                subscribersCount: 0,
                channelCategory: 'Official Studio',
                createdAt: new Date().toISOString(),
              });
              targetChannelId = newChannelRef.id;
              setExistingChannels((prev) => [...prev, { id: targetChannelId, name: enteredChannel }]);
            } catch (err) {
              console.warn('Could not auto-create channel doc:', err);
            }
          }
        }

        payload = {
          title: adultForm.title.trim(),
          poster: posterUrl,
          star: adultForm.star.trim(),
          rating: adultForm.rating,
          duration: adultForm.duration,
          category: adultForm.category,
          videoUrl_480p: url480,
          videoUrl_720p: url720,
          videoUrl_1080p: url1080,
          ...(enteredChannel && {
            channel: enteredChannel,
            ...(targetChannelId && { channelId: targetChannelId }),
          }),
          ...payload
        };
      } else if (activeTab === 'pornstars') {
        docKeySource = pornstarsForm.name;
        payload = {
          name: pornstarsForm.name.trim(),
          img: posterUrl,
          flag: pornstarsForm.flag.trim().toUpperCase(),
          rank: Number(pornstarsForm.rank) || 1,
          rating: pornstarsForm.rating,
          ...payload
        };
      } else if (activeTab === 'adult_categories') {
        docKeySource = categoriesForm.name;
        const isMovieCat = categoriesForm.targetType === 'movie_categories';
        payload = {
          name: categoriesForm.name.trim(),
          img: posterUrl,
          count: '0',
          categoryType: isMovieCat ? 'movie' : 'adult',
          ...payload
        };
      } else if (activeTab === 'channels') {
        docKeySource = channelsForm.name;
        payload = {
          name: channelsForm.name.trim(),
          logo: posterUrl,
          banner: bannerUrl || posterUrl,
          description: channelsForm.description.trim(),
          channelCategory: channelsForm.channelCategory.trim(),
          websiteUrl: channelsForm.websiteUrl.trim(),
          subscribersCount: 0,
          ...payload
        };
      }

      const docId = slugify(docKeySource) || `record_${Date.now()}`;
      const targetSaveCollection = (activeTab === 'adult_categories' && categoriesForm.targetType)
        ? categoriesForm.targetType
        : activeTab;
      await setDoc(doc(db, targetSaveCollection, docId), payload);

      finishUpload();
      setSuccess(true);
      setStatusMessage('Successfully uploaded to AWS S3 and saved to Firebase!');

      if (activeTab === 'movies') {
        setMoviesForm({ title: '', category: movieCategories[0], rating: '8.5' });
        setMoviesFiles({ poster: null, v480: null, v720: null, v1080: null });
      } else if (activeTab === 'adult_videos') {
        setAdultForm({ title: '', category: adultCategories[0], star: '', channel: '', channelId: '', duration: '10:00', rating: '8.5' });
        setAdultFiles({ poster: null, v480: null, v720: null, v1080: null });
      } else if (activeTab === 'pornstars') {
        setPornstarsForm({ name: '', flag: 'IN', rank: '1', rating: '8.5' });
        setPornstarsFiles({ poster: null });
      } else if (activeTab === 'adult_categories') {
        const catName = categoriesForm.name.trim();
        if (categoriesForm.targetType === 'movie_categories') {
          setMovieCategories((prev) => Array.from(new Set([...prev, catName])));
        } else {
          setAdultCategories((prev) => Array.from(new Set([...prev, catName])));
        }
        setCategoriesForm({ name: '', targetType: categoriesForm.targetType || 'adult_categories' });
        setCategoriesFiles({ poster: null });
      } else if (activeTab === 'channels') {
        setChannelsForm({ name: '', description: '', channelCategory: 'Official Studio', websiteUrl: '' });
        setChannelsFiles({ logo: null, banner: null });
      }
    } catch (error) {
      console.error('Error during upload process:', error);
      setErrorMsg('Upload failed. Check console logs and verify CORS settings on your S3 bucket.');
      setStatusMessage('');
    } finally {
      setUploading(false);
    }
  };

  const fileInput = (label, accept, onChange, chipClass) => (
    <div>
      <label className="block text-[9px] text-neutral-500 mb-0.5">{label}</label>
      <input
        type="file"
        accept={accept}
        onChange={onChange}
        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer ${chipClass}`}
      />
    </div>
  );

  const currentCategories = activeTab === 'movies' ? movieCategories : adultCategories;
  const filteredCategories = currentCategories.filter((cat) =>
    cat.toLowerCase().includes(categorySearchQuery.toLowerCase())
  );

  const filteredExistingStars = existingStars.filter((starName) =>
    starName.toLowerCase().includes((adultForm.star || '').toLowerCase())
  );

  const filteredExistingChannels = existingChannels.filter((ch) =>
    ch.name.toLowerCase().includes((adultForm.channel || '').toLowerCase())
  );

  const handleChannelInputChange = (value) => {
    // If the typed text exactly matches an existing channel, link it by id
    const match = existingChannels.find((ch) => ch.name.toLowerCase() === value.trim().toLowerCase());
    setAdultForm((prev) => ({ ...prev, channel: value, channelId: match ? match.id : '' }));
    setIsChannelDropdownOpen(true);
  };

  const filteredCountries = worldCountries.filter((c) =>
    c.name.toLowerCase().includes((pornstarsForm.flag || '').toLowerCase()) ||
    c.code.toLowerCase().includes((pornstarsForm.flag || '').toLowerCase())
  );

  const filteredDeleteItems = deleteItems.filter((item) => {
    const queryStr = deleteSearchQuery.toLowerCase();
    const title = (item.title || item.name || '').toLowerCase();
    const id = (item.id || '').toLowerCase();
    return title.includes(queryStr) || id.includes(queryStr);
  });

  const selectedDeleteOption = deleteHubOptions.find((o) => o.id === deleteTargetTab) || deleteHubOptions[0];

  return (
    <div className="min-h-screen bg-black text-white px-4 py-6 pb-28 space-y-6">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/profile')}
            className="p-2 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 rounded-full cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div>
            <h1 className="text-base font-black uppercase tracking-wider">Admin Management Hub</h1>
            <p className="text-[10px] text-neutral-400">AWS S3 Uploader & Firebase Deletion Manager</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const tTheme = TAB_THEME[t.id];
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? `${tTheme.tabActive} text-white shadow-lg`
                  : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'delete_hub' ? (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-4 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3 gap-2 flex-wrap">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" />
              <span>Delete Manager</span>
            </h2>

            <div className="relative w-36" ref={deleteComboRef}>
              <div
                onClick={() => setIsDeleteComboOpen((prev) => !prev)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white flex items-center justify-between cursor-pointer hover:border-neutral-700 transition-colors"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <selectedDeleteOption.icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-semibold truncate">{selectedDeleteOption.label}</span>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${isDeleteComboOpen ? 'rotate-180' : ''}`} />
              </div>

              {isDeleteComboOpen && (
                <div className="absolute top-full right-0 mt-1 w-44 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 p-1 space-y-0.5">
                  {deleteHubOptions.map((opt) => {
                    const Icon = opt.icon;
                    const isSelected = deleteTargetTab === opt.id;
                    return (
                      <div
                        key={opt.id}
                        onClick={() => {
                          setDeleteTargetTab(opt.id);
                          setIsDeleteComboOpen(false);
                        }}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-neutral-800 text-white font-bold'
                            : 'text-neutral-300 hover:bg-neutral-800/50 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-red-500' : 'text-neutral-400'}`} />
                          <span>{opt.label}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-red-500" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={deleteSearchQuery}
              onChange={(e) => setDeleteSearchQuery(e.target.value)}
              placeholder={`Search in ${deleteTargetTab.replace('_', ' ')}...`}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-slate-500 transition-colors placeholder:text-neutral-500"
            />
          </div>

          {loadingItems ? (
            <div className="flex items-center justify-center py-10 text-neutral-400 text-xs gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
              <span>Loading records…</span>
            </div>
          ) : filteredDeleteItems.length === 0 ? (
            <div className="text-center py-10 text-neutral-500 text-xs">
              {deleteItems.length === 0 ? `No records found in "${deleteTargetTab}".` : `No matches for "${deleteSearchQuery}".`}
            </div>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {filteredDeleteItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-neutral-950 border border-neutral-800 rounded-2xl gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {(item.poster || item.img || item.logo) && !brokenDeleteImageIds[item.id] && (
                      <img
                        src={item.poster || item.img || item.logo}
                        alt=""
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-neutral-800"
                        onError={() => setBrokenDeleteImageIds((prev) => ({ ...prev, [item.id]: true }))}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{item.title || item.name || 'Untitled Record'}</p>
                      <p className="text-[10px] text-neutral-400 capitalize">{deleteTargetTab.replace('_', ' ')} • ID: {item.id}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteItem(deleteTargetTab, item.id, item.title || item.name)}
                    className="p-2 bg-red-950/40 hover:bg-red-900/60 border border-red-800/60 rounded-xl text-red-400 hover:text-white transition-all cursor-pointer shrink-0"
                    title="Delete Record"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`relative bg-gradient-to-b ${theme.panelGrad} border border-neutral-800 rounded-3xl shadow-xl overflow-hidden`}>
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div>
                <p className={`text-[9px] font-bold tracking-[0.2em] uppercase ${theme.chip.split(' ').pop()}`}>
                  {theme.tagline}
                </p>
                <h2 className="text-sm font-black uppercase tracking-wide flex items-center gap-1.5">
                  <theme.icon className="w-4 h-4" style={{ color: theme.accentHex }} />
                  <span>Upload to {theme.label}</span>
                </h2>
              </div>
              <Sparkles className="w-4 h-4" style={{ color: theme.accentHex, opacity: 0.6 }} />
            </div>

            <div className="grid grid-cols-[1fr_92px] gap-4">
              <form onSubmit={handleFormSubmit} className="space-y-3">
                {/* --- MOVIES TAB FORM --- */}
                {activeTab === 'movies' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Title</label>
                      <input
                        type="text"
                        value={moviesForm.title}
                        onChange={(e) => setMoviesForm({ ...moviesForm, title: e.target.value })}
                        placeholder="Video title"
                        required
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div className="relative" ref={comboboxRef}>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Select Movie Category</span>
                      </label>
                      <div
                        onClick={() => setIsComboboxOpen((prev) => !prev)}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white flex items-center justify-between cursor-pointer transition-colors ${theme.ring}`}
                      >
                        <span className="font-semibold truncate">{moviesForm.category || 'Select category...'}</span>
                        <ChevronDown className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${isComboboxOpen ? 'rotate-180' : ''}`} />
                      </div>

                      {isComboboxOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                          <div className="p-2 border-b border-neutral-800 flex items-center gap-2 bg-neutral-950">
                            <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <input
                              type="text"
                              value={categorySearchQuery}
                              onChange={(e) => setCategorySearchQuery(e.target.value)}
                              placeholder="Search category..."
                              className="w-full bg-transparent text-xs text-white outline-none placeholder:text-neutral-600"
                              autoFocus
                            />
                          </div>
                          <div className="max-h-44 overflow-y-auto no-scrollbar p-1 space-y-0.5">
                            {categorySearchQuery.trim() && !filteredCategories.some((c) => c.toLowerCase() === categorySearchQuery.trim().toLowerCase()) && (
                              <div
                                onClick={() => {
                                  const customCat = categorySearchQuery.trim();
                                  setMoviesForm({ ...moviesForm, category: customCat });
                                  setMovieCategories((prev) => Array.from(new Set([...prev, customCat])));
                                  setIsComboboxOpen(false);
                                  setCategorySearchQuery('');
                                }}
                                className="px-3 py-2 rounded-xl text-xs cursor-pointer text-red-400 hover:bg-neutral-800 font-bold flex items-center gap-1.5 border-b border-neutral-800/80 mb-1"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-red-500" />
                                <span>+ Use "{categorySearchQuery.trim()}" as Category</span>
                              </div>
                            )}
                            {filteredCategories.length === 0 && !categorySearchQuery.trim() ? (
                              <div className="px-3 py-2.5 text-[11px] text-neutral-500 text-center">No categories found</div>
                            ) : (
                              filteredCategories.map((cat) => {
                                const isSelected = moviesForm.category === cat;
                                return (
                                  <div
                                    key={cat}
                                    onClick={() => {
                                      setMoviesForm({ ...moviesForm, category: cat });
                                      setIsComboboxOpen(false);
                                      setCategorySearchQuery('');
                                    }}
                                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                                      isSelected ? 'bg-neutral-800 text-white font-bold' : 'text-neutral-300 hover:bg-neutral-800/50 hover:text-white'
                                    }`}
                                  >
                                    <span>{cat}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Poster / Thumbnail Image File</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setMoviesFiles({ ...moviesFiles, poster: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" /> Rating</label>
                      <input
                        type="text"
                        value={moviesForm.rating}
                        onChange={(e) => setMoviesForm({ ...moviesForm, rating: e.target.value })}
                        placeholder="8.5"
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div className="space-y-2 pt-2 border-t border-neutral-800">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase flex items-center gap-1.5">
                        <FileVideo className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Video Resolution Files (AWS S3)</span>
                      </p>
                      {fileInput('480p Video File', 'video/*', (e) => handleVideoFileChange(e, 'v480'), 'file:bg-neutral-800')}
                      {fileInput('720p Video File (HD)', 'video/*', (e) => handleVideoFileChange(e, 'v720'), 'file:bg-neutral-800')}
                      {fileInput('1080p Video File (Full HD)', 'video/*', (e) => handleVideoFileChange(e, 'v1080'), 'file:bg-neutral-800')}
                    </div>
                  </>
                )}

                {/* --- ADULT VIDEOS TAB FORM --- */}
                {activeTab === 'adult_videos' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Title</label>
                      <input
                        type="text"
                        value={adultForm.title}
                        onChange={(e) => setAdultForm({ ...adultForm, title: e.target.value })}
                        placeholder="X video title"
                        required
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div className="relative" ref={comboboxRef}>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Select Adult Category</span>
                      </label>
                      <div
                        onClick={() => setIsComboboxOpen((prev) => !prev)}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white flex items-center justify-between cursor-pointer transition-colors ${theme.ring}`}
                      >
                        <span className="font-semibold truncate">{adultForm.category || 'Select category...'}</span>
                        <ChevronDown className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${isComboboxOpen ? 'rotate-180' : ''}`} />
                      </div>

                      {isComboboxOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                          <div className="p-2 border-b border-neutral-800 flex items-center gap-2 bg-neutral-950">
                            <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <input
                              type="text"
                              value={categorySearchQuery}
                              onChange={(e) => setCategorySearchQuery(e.target.value)}
                              placeholder="Search category..."
                              className="w-full bg-transparent text-xs text-white outline-none placeholder:text-neutral-600"
                              autoFocus
                            />
                          </div>
                          <div className="max-h-44 overflow-y-auto no-scrollbar p-1 space-y-0.5">
                            {categorySearchQuery.trim() && !filteredCategories.some((c) => c.toLowerCase() === categorySearchQuery.trim().toLowerCase()) && (
                              <div
                                onClick={() => {
                                  const customCat = categorySearchQuery.trim();
                                  setAdultForm({ ...adultForm, category: customCat });
                                  setAdultCategories((prev) => Array.from(new Set([...prev, customCat])));
                                  setIsComboboxOpen(false);
                                  setCategorySearchQuery('');
                                }}
                                className="px-3 py-2 rounded-xl text-xs cursor-pointer text-fuchsia-400 hover:bg-neutral-800 font-bold flex items-center gap-1.5 border-b border-neutral-800/80 mb-1"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-fuchsia-500" />
                                <span>+ Use "{categorySearchQuery.trim()}" as Category</span>
                              </div>
                            )}
                            {filteredCategories.length === 0 && !categorySearchQuery.trim() ? (
                              <div className="px-3 py-2.5 text-[11px] text-neutral-500 text-center">No categories found</div>
                            ) : (
                              filteredCategories.map((cat) => {
                                const isSelected = adultForm.category === cat;
                                return (
                                  <div
                                    key={cat}
                                    onClick={() => {
                                      setAdultForm({ ...adultForm, category: cat });
                                      setIsComboboxOpen(false);
                                      setCategorySearchQuery('');
                                    }}
                                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                                      isSelected ? 'bg-neutral-800 text-white font-bold' : 'text-neutral-300 hover:bg-neutral-800/50 hover:text-white'
                                    }`}
                                  >
                                    <span>{cat}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Thumbnail Image File</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setAdultFiles({ ...adultFiles, poster: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="relative" ref={starDropdownRef}>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Featured Star</label>
                        <input
                          type="text"
                          value={adultForm.star}
                          onChange={(e) => {
                            setAdultForm({ ...adultForm, star: e.target.value });
                            setIsStarDropdownOpen(true);
                          }}
                          onFocus={() => setIsStarDropdownOpen(true)}
                          placeholder="Star name"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />

                        {isStarDropdownOpen && filteredExistingStars.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-40 overflow-y-auto no-scrollbar p-1 space-y-0.5">
                            {filteredExistingStars.map((sName) => (
                              <div
                                key={sName}
                                onClick={() => {
                                  setAdultForm({ ...adultForm, star: sName });
                                  setIsStarDropdownOpen(false);
                                }}
                                className="px-3 py-2 rounded-xl text-xs text-neutral-300 hover:bg-neutral-800 hover:text-white cursor-pointer flex items-center justify-between"
                              >
                                <span className="font-semibold">{sName}</span>
                                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Duration</label>
                        <input
                          type="text"
                          value={adultForm.duration}
                          onChange={(e) => setAdultForm({ ...adultForm, duration: e.target.value })}
                          placeholder="10:00"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />
                      </div>
                    </div>

                    <div className="relative" ref={channelDropdownRef}>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <Tv className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Channel</span>
                        <span className="normal-case font-semibold text-neutral-600 tracking-normal">(optional)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={adultForm.channel}
                          onChange={(e) => handleChannelInputChange(e.target.value)}
                          onFocus={() => setIsChannelDropdownOpen(true)}
                          placeholder="Channel / studio name"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-3 pr-8 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />
                        {adultForm.channel && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdultForm({ ...adultForm, channel: '', channelId: '' });
                              setIsChannelDropdownOpen(false);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"
                            aria-label="Clear channel"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {adultForm.channelId && (
                        <p className="mt-1 text-[9px] font-semibold flex items-center gap-1" style={{ color: theme.accentHex }}>
                          <Check className="w-3 h-3" /> Linked to existing channel
                        </p>
                      )}

                      {isChannelDropdownOpen && filteredExistingChannels.length > 0 && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-40 overflow-y-auto no-scrollbar p-1 space-y-0.5">
                          {filteredExistingChannels.map((ch) => (
                            <div
                              key={ch.id}
                              onClick={() => {
                                setAdultForm({ ...adultForm, channel: ch.name, channelId: ch.id });
                                setIsChannelDropdownOpen(false);
                              }}
                              className="px-3 py-2 rounded-xl text-xs text-neutral-300 hover:bg-neutral-800 hover:text-white cursor-pointer flex items-center justify-between"
                            >
                              <span className="font-semibold truncate">{ch.name}</span>
                              <Tv className="w-3 h-3 shrink-0" style={{ color: theme.accentHex }} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" /> Rating</label>
                      <input
                        type="text"
                        value={adultForm.rating}
                        onChange={(e) => setAdultForm({ ...adultForm, rating: e.target.value })}
                        placeholder="8.5"
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div className="space-y-2 pt-2 border-t border-neutral-800">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase flex items-center gap-1.5">
                        <FileVideo className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Video Resolution Files (AWS S3)</span>
                      </p>
                      {fileInput('480p Video File', 'video/*', (e) => handleVideoFileChange(e, 'v480'), 'file:bg-neutral-800')}
                      {fileInput('720p Video File (HD)', 'video/*', (e) => handleVideoFileChange(e, 'v720'), 'file:bg-neutral-800')}
                      {fileInput('1080p Video File (Full HD)', 'video/*', (e) => handleVideoFileChange(e, 'v1080'), 'file:bg-neutral-800')}
                    </div>
                  </>
                )}

                {/* --- PORNSTARS TAB FORM (WITH WORLD COUNTRIES AUTOCOMPLETE) --- */}
                {activeTab === 'pornstars' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Name</label>
                      <input
                        type="text"
                        value={pornstarsForm.name}
                        onChange={(e) => setPornstarsForm({ ...pornstarsForm, name: e.target.value })}
                        placeholder="Pornstar name"
                        required
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Photo File</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPornstarsFiles({ poster: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="relative" ref={countryDropdownRef}>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Flag className="w-3 h-3" /> Country Code</label>
                        <input
                          type="text"
                          value={pornstarsForm.flag}
                          onChange={(e) => {
                            setPornstarsForm({ ...pornstarsForm, flag: e.target.value.toUpperCase() });
                            setIsCountryDropdownOpen(true);
                          }}
                          onFocus={() => setIsCountryDropdownOpen(true)}
                          placeholder="IN or India"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors uppercase ${theme.ring}`}
                        />

                        {isCountryDropdownOpen && filteredCountries.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-48 overflow-y-auto no-scrollbar p-1 space-y-0.5">
                            {filteredCountries.map((cObj) => (
                              <div
                                key={cObj.code}
                                onClick={() => {
                                  setPornstarsForm({ ...pornstarsForm, flag: cObj.code });
                                  setIsCountryDropdownOpen(false);
                                }}
                                className="px-3 py-2 rounded-xl text-xs text-neutral-300 hover:bg-neutral-800 hover:text-white cursor-pointer flex items-center justify-between"
                              >
                                <span className="flex items-center gap-2 truncate">
                                  <span className="text-sm">{cObj.flag}</span>
                                  <span className="font-semibold truncate">{cObj.name}</span>
                                </span>
                                <span className="font-mono text-neutral-400 font-bold shrink-0">{cObj.code}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Hash className="w-3 h-3" /> Rank</label>
                        <input
                          type="number"
                          value={pornstarsForm.rank}
                          onChange={(e) => setPornstarsForm({ ...pornstarsForm, rank: e.target.value })}
                          placeholder="1"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" /> Rating</label>
                      <input
                        type="text"
                        value={pornstarsForm.rating}
                        onChange={(e) => setPornstarsForm({ ...pornstarsForm, rating: e.target.value })}
                        placeholder="8.5"
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>
                  </>
                )}

                {/* --- CATEGORIES TAB FORM --- */}
                {activeTab === 'adult_categories' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1.5">Category Type</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCategoriesForm((prev) => ({ ...prev, targetType: 'adult_categories' }))}
                          className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                            categoriesForm.targetType === 'adult_categories'
                              ? 'bg-gradient-to-r from-fuchsia-600 to-purple-700 text-white shadow-lg shadow-fuchsia-950/50 border border-fuchsia-400/40'
                              : 'bg-neutral-950 text-neutral-400 border border-neutral-800 hover:text-white'
                          }`}
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>18+ Adult Category</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCategoriesForm((prev) => ({ ...prev, targetType: 'movie_categories' }))}
                          className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                            categoriesForm.targetType === 'movie_categories'
                              ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-950/50 border border-red-400/40'
                              : 'bg-neutral-950 text-neutral-400 border border-neutral-800 hover:text-white'
                          }`}
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Movie Category</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Category Title</label>
                      <input
                        type="text"
                        value={categoriesForm.name}
                        onChange={(e) => setCategoriesForm({ ...categoriesForm, name: e.target.value })}
                        placeholder="Category name"
                        required
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Tile Image File (Cover / Thumbnail)</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setCategoriesFiles({ poster: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>
                  </>
                )}

                {/* --- CHANNELS TAB FORM WITH OPTIONAL CONTENT FIELDS ADDED --- */}
                {activeTab === 'channels' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Channel Name</label>
                      <input
                        type="text"
                        value={channelsForm.name}
                        onChange={(e) => setChannelsForm({ ...channelsForm, name: e.target.value })}
                        placeholder="Channel title"
                        required
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Channel Logo Image File</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setChannelsFiles({ ...channelsFiles, logo: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1.5">
                        <Layout className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Channel Banner Image File</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setChannelsFiles({ ...channelsFiles, banner: e.target.files[0] })}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:text-white cursor-pointer file:bg-gradient-to-r ${theme.grad}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Description</label>
                      <textarea
                        value={channelsForm.description}
                        onChange={(e) => setChannelsForm({ ...channelsForm, description: e.target.value })}
                        placeholder="What this channel is about"
                        rows={2}
                        className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none resize-none transition-colors ${theme.ring}`}
                      />
                    </div>

                    {/* Optional Content Fields Added Here */}
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-neutral-800">
                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">Badge / Type (Opt)</label>
                        <input
                          type="text"
                          value={channelsForm.channelCategory}
                          onChange={(e) => setChannelsForm({ ...channelsForm, channelCategory: e.target.value })}
                          placeholder="Official Studio"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1 flex items-center gap-1">
                          <Globe className="w-3 h-3" /> Website / Social (Opt)
                        </label>
                        <input
                          type="url"
                          value={channelsForm.websiteUrl}
                          onChange={(e) => setChannelsForm({ ...channelsForm, websiteUrl: e.target.value })}
                          placeholder="https://studio.com"
                          className={`w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors ${theme.ring}`}
                        />
                      </div>
                    </div>
                  </>
                )}

                {errorMsg && (
                  <div className="flex items-center gap-2 p-2.5 bg-red-950/30 border border-red-800/40 rounded-xl text-[11px] text-red-400">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {uploading && (
                  <div className="p-3 bg-neutral-950/60 border border-neutral-800 rounded-xl text-xs text-neutral-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: theme.accentHex }} />
                    <span>{statusMessage} (Check Upload Center for background progress)</span>
                  </div>
                )}

                {success && (
                  <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/40 rounded-xl text-xs text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{statusMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploading}
                  className={`w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r ${theme.grad} text-white rounded-xl text-xs font-bold shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50 mt-4`}
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? `Uploading in background…` : `Upload to ${theme.label}`}</span>
                </button>
              </form>

              <div className="flex flex-col items-center gap-4">
                {activeTab === 'movies' && (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-full aspect-[2/3] rounded-lg overflow-hidden border border-neutral-800 bg-neutral-950 relative shadow-lg">
                      <img src={posterPreviewUrl || 'https://images.unsplash.com/photo-1485846234645-a62644f84728'} alt="" className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-1.5">
                        <p className="text-[9px] font-bold text-white leading-tight line-clamp-2">{moviesForm.title.trim() || 'Untitled'}</p>
                      </div>
                    </div>
                    <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Poster preview</span>
                  </div>
                )}
                {activeTab === 'adult_videos' && (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-full aspect-video rounded-lg overflow-hidden border border-fuchsia-800/40 bg-neutral-950 relative shadow-lg">
                      {posterPreviewUrl ? <img src={posterPreviewUrl} alt="" className="w-full h-full object-cover" /> : <Video className="w-6 h-6 text-neutral-700 m-auto" />}
                    </div>
                    <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Thumbnail preview</span>
                  </div>
                )}
                {activeTab === 'pornstars' && (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-full aspect-square rounded-xl overflow-hidden border-2 border-amber-500/50 bg-neutral-950 relative">
                      {posterPreviewUrl ? <img src={posterPreviewUrl} alt="" className="w-full h-full object-cover" /> : <Star className="w-6 h-6 text-neutral-700 m-auto" />}
                    </div>
                    <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Talent card</span>
                  </div>
                )}
                {activeTab === 'adult_categories' && (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-full aspect-square rounded-lg overflow-hidden border border-cyan-800/40 bg-neutral-950 relative flex items-center justify-center">
                      <p className="text-[11px] font-black text-white text-center px-1">{categoriesForm.name.trim() || 'Category'}</p>
                    </div>
                    <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Tile preview</span>
                  </div>
                )}
                {activeTab === 'channels' && (
                  <>
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-sky-500/60 bg-neutral-900 flex items-center justify-center">
                        {posterPreviewUrl ? <img src={posterPreviewUrl} alt="" className="w-full h-full object-cover" /> : <Radio className="w-5 h-5 text-neutral-700" />}
                      </div>
                      <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Logo preview</span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 w-full">
                      <div className="w-full aspect-video rounded-lg overflow-hidden border border-sky-800/40 bg-neutral-900 flex items-center justify-center relative">
                        {bannerPreviewUrl ? <img src={bannerPreviewUrl} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-4 h-4 text-neutral-700" />}
                      </div>
                      <span className="text-[8px] font-bold text-neutral-600 tracking-widest uppercase">Banner preview</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUploadHub;