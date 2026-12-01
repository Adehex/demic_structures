import React, { useId, useRef, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, FolderOpenIcon, Loader2Icon, PlusIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import type { StagePhoto } from '../../data/caseStudy';
import { inputClass } from './Field';
import { IconButton } from './IconButton';
import { moveItem, removeAt, replaceAt } from '../../utils/array';
import { uploadMediaFile } from '../../utils/mediaUpload';
import { MediaPickerModal } from './MediaPickerModal';

type PhotoListEditorProps = {
  photos: StagePhoto[];
  onChange: (update: (photos: StagePhoto[]) => StagePhoto[]) => void;
  defaultAlt: string;
};

export function PhotoListEditor({ photos, onChange, defaultAlt }: PhotoListEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const linkId = useId();

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const added: StagePhoto[] = [];
    const failures: string[] = [];
    for (const [index, file] of Array.from(files).entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      try {
        const item = await uploadMediaFile(file);
        added.push({ src: item.url, alt: defaultAlt });
      } catch (err) {
        failures.push(`${file.name} — ${err instanceof Error ? err.message : 'Upload failed.'}`);
      }
    }
    if (added.length) onChange((current) => [...current, ...added]);
    if (failures.length) setError(failures.join(' '));
    setProgress(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSelectFromLibrary = (src: string) => {
    onChange((current) => [...current, { src, alt: defaultAlt }]);
    setPickerOpen(false);
  };

  const addLink = () => {
    const src = link.trim();
    if (!src) return;
    onChange((current) => [...current, { src, alt: defaultAlt }]);
    setLink('');
  };

  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-ink-700">
        Photos <span className="font-normal text-ink-400">· first photo shows first on the website</span>
      </p>

      {photos.length > 0 ?
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, i) =>
        <li key={`${photo.src.slice(-40)}-${i}`} className="flex flex-col overflow-hidden rounded-md border border-bone-200">
              <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
              <div className="flex flex-1 flex-col gap-2 p-2">
                <label className="sr-only" htmlFor={`alt-${i}-${photo.src.length}`}>
                  Photo {i + 1} description
                </label>
                <input
              id={`alt-${i}-${photo.src.length}`}
              value={photo.alt}
              onChange={(e) => {
                const alt = e.target.value;
                onChange((current) => replaceAt(current, i, { ...photo, alt }));
              }}
              placeholder="Describe the photo"
              className={`${inputClass} !px-2.5 !py-1.5 !text-xs`} />
            
                <div className="mt-auto flex items-center justify-between">
                  <div className="flex">
                    <IconButton label="Move earlier" onClick={() => onChange((current) => moveItem(current, i, i - 1))} disabled={i === 0}>
                      <ArrowLeftIcon className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                  label="Move later"
                  onClick={() => onChange((current) => moveItem(current, i, i + 1))}
                  disabled={i === photos.length - 1}>
                  
                      <ArrowRightIcon className="h-4 w-4" />
                    </IconButton>
                  </div>
                  <IconButton label="Remove photo" tone="danger" onClick={() => onChange((current) => removeAt(current, i))}>
                    <Trash2Icon className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
            </li>
        )}
        </ul> :

      <p className="rounded-md border border-dashed border-bone-200 bg-bone-50 px-4 py-6 text-center text-sm text-ink-600">
          No photos yet. The website shows a “Not started yet” card for this stage.
        </p>
      }

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={Boolean(progress)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 ease-out hover:bg-ink-700 disabled:opacity-60">
          
          {progress ? <Loader2Icon className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />}
          <span aria-live="polite">{progress ?? 'Upload photos'}</span>
        </button>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-bone-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-ink-900 shadow-sm transition hover:bg-bone-50 hover:border-ink-900">
          <FolderOpenIcon className="h-4 w-4 text-ink-600" />
          Choose from Library
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          disabled={Boolean(progress)}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => handleFiles(e.target.files)} />
        
        <div className="flex flex-1 gap-2">
          <label htmlFor={linkId} className="sr-only">
            Photo link
          </label>
          <input
            id={linkId}
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLink())}
            placeholder="…or paste a photo link"
            className={inputClass} />
          
          <button
            type="button"
            onClick={addLink}
            disabled={!link.trim()}
            aria-label="Add photo from link"
            className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-md border border-bone-200 text-ink-900 hover:border-ink-900 disabled:opacity-40">
            
            <PlusIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
      {error &&
      <p role="alert" className="mt-2 text-xs font-medium text-red-700">
          {error}
        </p>
      }

      <MediaPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectFromLibrary}
        typeFilter="image"
        title="Select Photo from Media Library"
      />
    </div>);

}
