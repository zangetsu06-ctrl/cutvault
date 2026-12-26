/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useRef, useCallback } from 'react';
import { ASSET_CATEGORIES } from '../api/assets';

const AUDIO_CATEGORIES = ['Music', 'SFX'];

export default function AssetFormModal({ open, mode = 'create', initialAsset = null, onClose, onSubmit, submitting }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('B-Roll');
  const [duration, setDuration] = useState('');
  const [isPro, setIsPro] = useState(false);
  const [thumbnails, setThumbnails] = useState([]);
  const [selectedThumb, setSelectedThumb] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Cover image for audio files
  const [coverImage, setCoverImage] = useState(null);       // File object
  const [coverPreview, setCoverPreview] = useState(null);   // data-URL for preview

  const fileRef = useRef(null);
  const thumbRef = useRef(null);
  const coverRef = useRef(null);

  useEffect(() => {
    if (mode === 'edit' && initialAsset) {
      setTitle(initialAsset.title || initialAsset.original_name || '');
      setCategory(initialAsset.category || 'B-Roll');
      setDuration(initialAsset.duration || '');
      setIsPro(Boolean(initialAsset.is_pro));
      setFile(null);
      setThumbnails([]);
      setCoverImage(null);
      setCoverPreview(null);
    } else {
      setTitle('');
      setCategory('B-Roll');
      setDuration('');
      setIsPro(false);
      setFile(null);
      setThumbnails([]);
      setSelectedThumb(0);
      setCoverImage(null);
      setCoverPreview(null);
    }
  }, [initialAsset, mode, open]);

  const isAudio = file?.type?.startsWith('audio/');
  const isVideo = file?.type?.startsWith('video/');

  const processFile = useCallback((f) => {
    if (!f) return;
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^/.]+$/, ''));

    // If switching to audio, restrict category
    if (f.type.startsWith('audio/')) {
      setCategory(prev => AUDIO_CATEGORIES.includes(prev) ? prev : 'Music');
    }

    if (f.type.startsWith('video/') || f.type.startsWith('audio/')) {
      const url = URL.createObjectURL(f);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.src = url;
      v.onloadedmetadata = () => {
        if (v.duration) setDuration(Math.round(v.duration));
        if (f.type.startsWith('video/')) {
          const canvas = document.createElement('canvas');
          canvas.width = 480; canvas.height = 270;
          const ctx = canvas.getContext('2d');
          const times = [v.duration * 0.1, v.duration * 0.35, v.duration * 0.65].filter(t => isFinite(t) && t > 0);
          const snaps = [];
          let i = 0;
          const next = () => {
            if (i >= times.length) { URL.revokeObjectURL(url); setThumbnails(snaps); return; }
            v.currentTime = times[i];
          };
          v.onseeked = () => {
            ctx.drawImage(v, 0, 0, 480, 270);
            snaps.push(canvas.toDataURL('image/jpeg', 0.75));
            i++; next();
          };
          next();
        } else {
          URL.revokeObjectURL(url);
        }
      };
    }
  }, [title]);

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) processFile(f);
  };

  const handleCoverPick = (f) => {
    if (!f) return;
    setCoverImage(f);
    const reader = new FileReader();
    reader.onload = ev => setCoverPreview(ev.target.result);
    reader.readAsDataURL(f);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === 'create' && !file) { alert('Select a file.'); return; }
    onSubmit({
      file,
      title,
      category,
      duration: duration ? parseInt(duration, 10) : 0,
      is_pro: isPro ? 1 : 0,
      cover_image: coverImage || null,
    });
  };

  if (!open) return null;

  const availableCategories = isAudio ? AUDIO_CATEGORIES : ASSET_CATEGORIES;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-apple-fade" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-lg bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-2xl transition-colors animate-apple-pop">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            {mode === 'edit' ? 'Edit Asset' : 'Upload Asset'}
          </h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white transition-colors">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-5 flex flex-col gap-5 max-h-[75vh] overflow-y-auto">

            {/* Drop zone */}
            {mode === 'create' && (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
                className={`flex flex-col items-center gap-2 rounded-lg border border-dashed py-8 cursor-pointer transition-colors
                  ${dragging
                    ? 'border-zinc-400 dark:border-zinc-500 bg-zinc-50 dark:bg-zinc-800/40'
                    : 'border-zinc-300 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 bg-zinc-50/50 dark:bg-[#121214]/50'}`}
              >
                <input ref={fileRef} type="file" accept="video/*,audio/*,image/*" className="hidden"
                  onChange={e => { if (e.target.files[0]) processFile(e.target.files[0]); }} />
                {file ? (
                  <>
                    <span className="text-2xl">{isVideo ? '🎬' : isAudio ? '🎵' : '🖼️'}</span>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate max-w-[280px]">{file.name}</p>
                    <p className="text-xs text-zinc-500">{(file.size / 1024 / 1024).toFixed(1)} MB · click to change</p>
                  </>
                ) : (
                  <>
                    <svg className="h-6 w-6 text-zinc-400 dark:text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">Drop a file or <span className="font-semibold text-zinc-900 dark:text-white underline">browse</span></p>
                    <p className="text-xs text-zinc-400 dark:text-zinc-500">MP4, MOV, MP3, WAV, PNG, JPG</p>
                  </>
                )}
              </div>
            )}

            {/* Cover photo — audio only */}
            {(isAudio || (mode === 'edit' && initialAsset?.mime_type?.startsWith('audio/'))) && (
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">Cover Photo</label>
                <div
                  onClick={() => coverRef.current?.click()}
                  className="flex items-center gap-4 cursor-pointer rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-3 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                >
                  <input ref={coverRef} type="file" accept="image/*" className="hidden"
                    onChange={e => { if (e.target.files[0]) handleCoverPick(e.target.files[0]); }} />

                  {/* Preview or placeholder */}
                  <div className="relative h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                    {coverPreview ? (
                      <img src={coverPreview} alt="cover" className="h-full w-full object-cover" />
                    ) : (
                      <svg className="h-7 w-7 text-zinc-400 dark:text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                      </svg>
                    )}
                    {coverPreview && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setCoverImage(null); setCoverPreview(null); }}
                        className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white hover:bg-black"
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-white">
                      {coverPreview ? 'Change cover photo' : 'Add cover photo'}
                    </p>
                    <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">JPG, PNG, WEBP — shown as album art</p>
                  </div>
                </div>
              </div>
            )}

            {/* Thumbnail picker — video only */}
            {(isVideo && thumbnails.length > 0) && (
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">Thumbnail</label>
                <div className="flex gap-2 flex-wrap">
                  {thumbnails.map((src, i) => (
                    <button key={i} type="button" onClick={() => setSelectedThumb(i)}
                      className={`h-12 w-20 rounded overflow-hidden border-2 transition-colors ${selectedThumb === i ? 'border-zinc-900 dark:border-white' : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'}`}>
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                  <button type="button" onClick={() => thumbRef.current?.click()}
                    className="h-12 w-20 rounded border-2 border-dashed border-zinc-300 dark:border-zinc-800 hover:border-zinc-400 text-zinc-500 dark:text-zinc-400 text-xs transition-colors flex items-center justify-center">
                    Custom
                  </button>
                  <input ref={thumbRef} type="file" accept="image/*" className="hidden"
                    onChange={e => {
                      const f = e.target.files[0]; if (!f) return;
                      const r = new FileReader();
                      r.onload = ev => { setThumbnails(p => [...p, ev.target.result]); setSelectedThumb(thumbnails.length); };
                      r.readAsDataURL(f);
                    }} />
                </div>
              </div>
            )}

            {/* Title */}
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Title</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Asset name"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#121214] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
              />
            </div>

            {/* Category + Duration */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Category {isAudio && <span className="text-purple-400 dark:text-purple-500 ml-1">(audio)</span>}
                </label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#121214] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
                >
                  {availableCategories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Duration (sec)</label>
                <input
                  type="number"
                  value={duration}
                  onChange={e => setDuration(e.target.value)}
                  placeholder="Auto"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#121214] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Access tier */}
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">Access</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: false, label: 'Free', sub: 'Everyone' },
                  { value: true,  label: 'Pro only', sub: 'Members' },
                ].map(({ value, label, sub }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setIsPro(value)}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors ${
                      isPro === value
                        ? 'border-zinc-900 dark:border-white/40 bg-zinc-100 dark:bg-white/5'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className={`h-2 w-2 rounded-full flex-shrink-0 ${isPro === value ? 'bg-zinc-900 dark:bg-white' : 'bg-zinc-300 dark:bg-zinc-700'}`} />
                    <div>
                      <div className={`text-xs font-semibold ${isPro === value ? 'text-zinc-900 dark:text-white' : 'text-zinc-500'}`}>{label}</div>
                      <div className="text-[11px] text-zinc-400 dark:text-zinc-500">{sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 px-5 py-4 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={onClose}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="rounded-lg bg-zinc-900 dark:bg-white px-4 py-2 text-sm font-semibold text-white dark:text-black hover:bg-zinc-800 dark:hover:bg-zinc-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
              {submitting ? 'Uploading…' : mode === 'edit' ? 'Save' : 'Upload'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}