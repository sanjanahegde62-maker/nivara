import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { propertyService, getImageUrl } from '../../services/propertyService';
import type { PropertyResponse, PropertyImageResponse } from '../../types/api';
import {
  ImagePlus,
  Star,
  Trash2,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Building2,
  Home,
  DoorOpen,
  Briefcase,
  FileText,
  Upload,
  Check,
} from 'lucide-react';
import SaveToggle, { type ButtonStatus } from '../../components/ui/SaveToggle';
import AppDropdown from '../../components/ui/AppDropdown';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  address: z.string().min(5, 'Address is required'),
  propertyType: z.string().min(1, 'Type is required'),
  description: z.string().optional(),
});
type FormData = z.infer<typeof schema>;


interface Props {
  existing: PropertyResponse | null;
  onClose: () => void;
  onSaved: () => void;
}

interface NewFileItem {
  id: string; // temporary client uuid
  file: File;
  previewUrl: string;
}

export default function PropertyFormModal({ existing, onClose, onSaved }: Props) {
  const [serverError, setServerError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [hasSavedUpdate, setHasSavedUpdate] = useState(false);
  const [status, setStatus] = useState<ButtonStatus>('idle');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Existing images loaded from backend (for editing)
  const [existingImages, setExistingImages] = useState<PropertyImageResponse[]>([]);
  const [deletedImageIds, setDeletedImageIds] = useState<number[]>([]);
  const [existingCoverId, setExistingCoverId] = useState<number | null>(null);

  // Newly selected files (for both new property and editing)
  const [newFiles, setNewFiles] = useState<NewFileItem[]>([]);
  // If the cover is chosen from newFiles, record its temporary id
  const [newCoverId, setNewCoverId] = useState<string | null>(null);

  // Location & Coordinates (auto-resolved on backend from address)
  const [latitude] = useState<number | null>(existing?.latitude ?? null);
  const [longitude] = useState<number | null>(existing?.longitude ?? null);

  // Uploaded Property Map / Site Plan
  const mapFileInputRef = useRef<HTMLInputElement>(null);
  const [existingMapUrl, setExistingMapUrl] = useState<string | null>(existing?.mapUrl ?? null);
  const [existingMapName] = useState<string | null>(existing?.mapOriginalFileName ?? null);
  const [existingMapSize] = useState<number | null>(existing?.mapFileSize ?? null);
  const [deleteExistingMap, setDeleteExistingMap] = useState(false);

  const [pendingMapFile, setPendingMapFile] = useState<File | null>(null);
  const [pendingMapPreview, setPendingMapPreview] = useState<string | null>(null);
  const [mapError, setMapError] = useState('');

  const {
    setValue,
    watch,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: existing
      ? {
          name: existing.name,
          address: existing.address,
          propertyType: existing.propertyType,
          description: existing.description ?? '',
        }
      : {},
  });

  const selectedPropertyType = watch('propertyType');

  // Load existing images if editing
  useEffect(() => {
    if (existing) {
      propertyService
        .getImages(existing.id)
        .then((imgs) => {
          setExistingImages(imgs);
          const cover = imgs.find((img) => img.isCover);
          if (cover) {
            setExistingCoverId(cover.id);
          } else if (imgs.length > 0) {
            setExistingCoverId(imgs[0].id);
          }
        })
        .catch(() => {
          // If fetching images fails, continue with property edit
        });
    }
  }, [existing]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      newFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      if (pendingMapPreview) {
        URL.revokeObjectURL(pendingMapPreview);
      }
    };
  }, [newFiles, pendingMapPreview]);

  const MAP_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  const MAP_MAX_SIZE = 15 * 1024 * 1024; // 15MB

  function handleMapFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setMapError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!MAP_ALLOWED_TYPES.includes(file.type) && !file.name.toLowerCase().endsWith('.pdf')) {
      setMapError('Unsupported format. Please select a PNG, JPG, WebP image or PDF document.');
      return;
    }

    if (file.size > MAP_MAX_SIZE) {
      setMapError('File size exceeds the 15MB limit.');
      return;
    }

    if (pendingMapPreview) {
      URL.revokeObjectURL(pendingMapPreview);
    }

    setPendingMapFile(file);
    if (file.type.startsWith('image/')) {
      setPendingMapPreview(URL.createObjectURL(file));
    } else {
      setPendingMapPreview(null);
    }

    if (mapFileInputRef.current) {
      mapFileInputRef.current.value = '';
    }
  }

  function handleRemovePendingMap() {
    if (pendingMapPreview) {
      URL.revokeObjectURL(pendingMapPreview);
    }
    setPendingMapFile(null);
    setPendingMapPreview(null);
    setMapError('');
  }

  function handleRemoveExistingMap() {
    setDeleteExistingMap(true);
    setExistingMapUrl(null);
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setValidationError('');
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const validNewItems: NewFileItem[] = [];

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setValidationError(`"${file.name}" is not a supported format. Please use JPEG, PNG, WebP, or GIF.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setValidationError(`"${file.name}" exceeds the 10MB limit.`);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      validNewItems.push({
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        file,
        previewUrl,
      });
    }

    if (validNewItems.length > 0) {
      setNewFiles((prev) => {
        const next = [...prev, ...validNewItems];
        // If neither existing nor new cover is selected yet, default the first new image as cover
        if (existingCoverId === null && newCoverId === null) {
          setNewCoverId(next[0].id);
        }
        return next;
      });
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function removeExistingImage(id: number) {
    setExistingImages((prev) => prev.filter((img) => img.id !== id));
    setDeletedImageIds((prev) => [...prev, id]);
    if (existingCoverId === id) {
      // Find remaining
      const remaining = existingImages.filter((img) => img.id !== id);
      if (remaining.length > 0) {
        setExistingCoverId(remaining[0].id);
        setNewCoverId(null);
      } else if (newFiles.length > 0) {
        setExistingCoverId(null);
        setNewCoverId(newFiles[0].id);
      } else {
        setExistingCoverId(null);
        setNewCoverId(null);
      }
    }
  }

  function removeNewFile(id: string) {
    setNewFiles((prev) => {
      const removed = prev.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      const next = prev.filter((item) => item.id !== id);
      if (newCoverId === id) {
        if (existingImages.length > 0) {
          setExistingCoverId(existingImages[0].id);
          setNewCoverId(null);
        } else if (next.length > 0) {
          setNewCoverId(next[0].id);
        } else {
          setNewCoverId(null);
        }
      }
      return next;
    });
  }

  function setCover(type: 'existing' | 'new', id: number | string) {
    if (type === 'existing') {
      setExistingCoverId(id as number);
      setNewCoverId(null);
    } else {
      setNewCoverId(id as string);
      setExistingCoverId(null);
    }
  }

  function moveExistingImage(index: number, direction: 'left' | 'right') {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= existingImages.length) return;
    const reordered = [...existingImages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setExistingImages(reordered);
  }

  function moveNewFile(index: number, direction: 'left' | 'right') {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newFiles.length) return;
    const reordered = [...newFiles];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setNewFiles(reordered);
  }

  const hasMediaEdits =
    deletedImageIds.length > 0 ||
    newFiles.length > 0 ||
    pendingMapFile !== null ||
    deleteExistingMap;
  const hasChanges = isDirty || hasMediaEdits;
  const effectiveStatus = hasChanges && status === 'saved' ? 'idle' : status;

  function handleDismiss() {
    if (hasSavedUpdate) {
      onSaved();
    } else {
      onClose();
    }
  }

  async function onSubmit(data: FormData) {
    setServerError('');
    setValidationError('');
    setSaveSuccess('');
    setStatus('loading');

    try {
      const propertyPayload = {
        ...data,
        latitude: latitude !== null && !isNaN(Number(latitude)) ? Number(latitude) : undefined,
        longitude: longitude !== null && !isNaN(Number(longitude)) ? Number(longitude) : undefined,
      };

      let propertyId = existing?.id;

      if (existing) {
        await propertyService.update(existing.id, propertyPayload);
      } else {
        const created = await propertyService.create(propertyPayload);
        propertyId = created.id;
      }

      if (!propertyId) throw new Error('Failed to resolve property ID');

      // 1. Process property map upload / delete
      if (deleteExistingMap && !pendingMapFile && existing) {
        try {
          await propertyService.deleteMap(propertyId);
        } catch {
          // Non-blocking if map was already gone
        }
      }
      if (pendingMapFile) {
        await propertyService.uploadMap(propertyId, pendingMapFile);
      }

      // 1. Process deletions for existing images
      if (deletedImageIds.length > 0) {
        await Promise.all(
          deletedImageIds.map((imgId) => propertyService.deleteImage(propertyId!, imgId))
        );
      }

      // 2. Upload new files if any
      if (newFiles.length > 0) {
        // Find which new file is selected as cover (if any)
        const coverIdx = newCoverId
          ? newFiles.findIndex((item) => item.id === newCoverId)
          : existingCoverId === null
          ? 0
          : undefined;

        await propertyService.uploadImages(
          propertyId,
          newFiles.map((n) => n.file),
          coverIdx !== -1 ? coverIdx : undefined
        );
      }

      // 3. If an existing image was selected as cover, update it
      if (existingCoverId !== null && existing) {
        await propertyService.setCoverImage(propertyId, existingCoverId);
      }

      // 4. Update order for existing images if editing
      if (existing && existingImages.length > 1) {
        const currentOrder = existingImages.map((img) => img.id);
        await propertyService.reorderImages(propertyId, currentOrder);
      }

      if (existing) {
        reset(data);
        setDeletedImageIds([]);
        setNewFiles([]);
        setPendingMapFile(null);
        setPendingMapPreview(null);
        setDeleteExistingMap(false);
        setHasSavedUpdate(true);
        setSaveSuccess('Your property details have been saved.');
        setStatus('success');
      } else {
        setStatus('success');
        setTimeout(() => {
          setStatus('saved');
          setTimeout(() => {
            onSaved();
          }, 600);
        }, 800);
      }
    } catch (err: unknown) {
      setStatus('idle');
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to save property. Please check the details and try again.';
      setServerError(msg);
    }
  }

  const hasPhotos = existingImages.length > 0 || newFiles.length > 0;

  return (
    <Dialog open onOpenChange={(open) => { if (!open && status !== 'loading') handleDismiss(); }}>
      <DialogContent className="max-w-2xl p-6" disableBackdropClose={status === 'loading'}>
        <DialogHeader className="mb-5 flex-row items-center gap-2.5 space-y-0 border-b border-[#eeece6] pb-4 pr-8 dark:border-[#2c313d]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf0e9] text-[#526b4d]">
            <Building2 size={20} />
          </div>
          <div>
            <DialogTitle>
              {existing ? 'Edit property' : 'Add new property'}
            </DialogTitle>
            <DialogDescription>
              {existing
                ? 'Update property details and manage real photographs.'
                : 'Add a new property to your portfolio with authentic photos.'}
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogClose onClick={handleDismiss} disabled={status === 'loading'} />

        {serverError && (
          <div className="mb-4 flex items-center gap-2 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle size={16} className="shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {validationError && (
          <div className="mb-4 flex items-center gap-2 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertCircle size={16} className="shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Property name *</label>
              <input
                type="text"
                placeholder="e.g. Skyline Residency"
                className="input-field"
                {...register('name')}
              />
              {errors.name && <p className="mt-1.5 text-xs text-red-600">{errors.name.message}</p>}
            </div>

            <div>
              <AppDropdown<string>
                label="Property type *"
                placeholder="Select type…"
                value={selectedPropertyType || null}
                options={[
                  { value: 'APARTMENT', label: 'Apartment', icon: Building2 },
                  { value: 'HOUSE', label: 'House', icon: Home },
                  { value: 'VILLA', label: 'Villa', icon: Home },
                  { value: 'COMMERCIAL', label: 'Commercial', icon: Briefcase },
                  { value: 'STUDIO', label: 'Studio', icon: DoorOpen },
                  { value: 'PENTHOUSE', label: 'Penthouse', icon: Star },
                ]}
                onChange={(val) => {
                  setValue('propertyType', val, { shouldValidate: true, shouldDirty: true });
                  setStatus('idle');
                }}
                error={errors.propertyType?.message}
              />
            </div>
          </div>

          <div>
            <label className="label">Full address *</label>
            <input
              type="text"
              placeholder="e.g. 104 MG Road, Indiranagar, Bengaluru"
              className="input-field"
              {...register('address')}
            />
            {errors.address && <p className="mt-1.5 text-xs text-red-600">{errors.address.message}</p>}
          </div>

          <div>
            <label className="label">Description (optional)</label>
            <textarea
              rows={2}
              placeholder="Provide key highlights of the building, amenities, or surrounding area…"
              className="input-field resize-none"
              {...register('description')}
            />
          </div>

          {/* ─── Property Map / Site Plan Document (Optional) ─── */}
          <div className="border-t border-[#eeece6] pt-4 space-y-3">
            <div className="rounded-lg border border-[#e5e1d5] bg-[#faf9f5] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#172F3B] flex items-center gap-1.5">
                    <FileText size={13} className="text-[#526b4d]" />
                    Property Map / Site Plan Document
                  </span>
                  <p className="text-[11px] text-[#738080] mt-0.5">
                    Upload floor plan, architectural layout, or site map (PNG, JPG, WebP, PDF · Max 15MB)
                  </p>
                </div>
              </div>

              {mapError && (
                <div className="flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle size={13} />
                  <span>{mapError}</span>
                </div>
              )}

              {/* Hidden file input for Map */}
              <input
                ref={mapFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={handleMapFileSelect}
              />

              {/* Existing map document card (if editing) */}
              {existingMapUrl && !pendingMapFile && (
                <div className="flex items-center justify-between rounded-md border border-[#d9d5c9] bg-white p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#edf0e9] text-[#526b4d]">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172F3B] truncate">
                        {existingMapName || 'Current Property Map Document'}
                      </p>
                      <p className="text-[10px] text-[#738080]">
                        Saved document{existingMapSize ? ` · ${(existingMapSize / 1024).toFixed(0)} KB` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => mapFileInputRef.current?.click()}
                      className="rounded-sm border border-[#d9ded9] bg-white px-2.5 py-1 text-xs font-semibold text-[#52666b] hover:bg-[#f6f4ee]"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveExistingMap}
                      className="rounded-sm p-1.5 text-[#9b4e43] hover:bg-red-50"
                      title="Remove map"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Pending new file selection preview */}
              {pendingMapFile && (
                <div className="flex items-center justify-between rounded-md border border-[#c6d7c4] bg-[#f5f9f4] p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {pendingMapPreview ? (
                      <img
                        src={pendingMapPreview}
                        alt="Preview"
                        className="h-10 w-10 shrink-0 rounded object-cover border border-[#b9ccb6]"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#edf2ea] text-[#526b4d]">
                        <FileText size={20} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172F3B] truncate">
                        {pendingMapFile.name}
                      </p>
                      <p className="text-[10px] text-[#526b4d] font-medium">
                        {(pendingMapFile.size / 1024).toFixed(0)} KB · Ready to save
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemovePendingMap}
                    className="rounded-sm p-1.5 text-[#9b4e43] hover:bg-red-50"
                    title="Remove pending selection"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}

              {/* Empty state / upload trigger */}
              {!existingMapUrl && !pendingMapFile && (
                <div
                  onClick={() => mapFileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-[#d9ded9] bg-white p-4 text-center transition hover:border-[#526b4d] hover:bg-[#fcfbf7]"
                >
                  <Upload size={18} className="text-[#738080] mb-1" />
                  <p className="text-xs font-semibold text-[#172F3B]">
                    Click to select a property map or layout document
                  </p>
                  <p className="text-[11px] text-[#738080]">PNG, JPG, WebP, PDF up to 15MB</p>
                </div>
              )}
            </div>
          </div>

          {/* Photograph Upload & Management Section */}
          <div className="border-t border-[#eeece6] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <label className="label mb-0.5 text-sm font-semibold text-[#172F3B]">
                  Property photographs
                </label>
                <p className="text-xs text-[#738080]">
                  Upload genuine photographs of this property. The cover photo will appear on the listing cards.
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#899390]">Max 10MB each (JPG, PNG, WebP)</span>
            </div>

            {/* Hidden File Input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Upload Dropzone / Trigger */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="group flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed border-[#d9ded9] bg-[#faf9f5] p-5 text-center transition hover:border-[#526b4d] hover:bg-[#edf2e9]/40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#526b4d] shadow-sm transition group-hover:scale-105">
                <ImagePlus size={20} />
              </div>
              <p className="mt-2 text-xs font-semibold text-[#172F3B]">
                Click to browse photographs or drop them here
              </p>
              <p className="text-[11px] text-[#738080]">
                Select multiple photos of exterior, lobby, or amenities
              </p>
            </div>

            {/* Photos Preview Grid */}
            {hasPhotos && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#738080]">
                  <span>
                    {existingImages.length + newFiles.length} photo(s) selected
                  </span>
                  <span className="text-[11px] text-[#526b4d]">
                    ★ Cover photo will be featured on property listings
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {/* Existing Images */}
                  {existingImages.map((img, idx) => {
                    const isCover = existingCoverId === img.id;
                    const fullUrl = getImageUrl(img.url);

                    return (
                      <div
                        key={`existing-${img.id}`}
                        className={`group relative aspect-[4/3] overflow-hidden rounded-sm border bg-[#f1f0ea] transition ${
                          isCover ? 'ring-2 ring-[#172F3B] border-transparent' : 'border-[#d9ded9]'
                        }`}
                      >
                        {fullUrl && (
                          <img
                            src={fullUrl}
                            alt={img.originalFileName}
                            className="h-full w-full object-cover"
                          />
                        )}

                        {/* Cover Badge */}
                        {isCover && (
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded bg-[#172F3B] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow">
                            <Star size={10} className="fill-white" />
                            <span>Cover</span>
                          </div>
                        )}

                        {/* Overlay Controls */}
                        <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-black/20 to-black/60 p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <div className="flex justify-between items-center">
                            {!isCover ? (
                              <button
                                type="button"
                                onClick={() => setCover('existing', img.id)}
                                className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-[#172F3B] hover:bg-white shadow"
                                title="Set as cover photo"
                              >
                                Set cover
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => removeExistingImage(img.id)}
                              className="rounded bg-red-600/90 p-1 text-white hover:bg-red-700 shadow"
                              title="Delete photo"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {/* Reordering Controls */}
                          <div className="flex justify-between items-center text-white">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveExistingImage(idx, 'left')}
                              className="rounded bg-black/60 p-1 hover:bg-black/80 disabled:opacity-30"
                              title="Move photo left"
                            >
                              <ArrowLeft size={12} />
                            </button>
                            <span className="text-[9px] text-white/80">#{idx + 1}</span>
                            <button
                              type="button"
                              disabled={idx === existingImages.length - 1}
                              onClick={() => moveExistingImage(idx, 'right')}
                              className="rounded bg-black/60 p-1 hover:bg-black/80 disabled:opacity-30"
                              title="Move photo right"
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* New Files */}
                  {newFiles.map((item, idx) => {
                    const isCover = newCoverId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`group relative aspect-[4/3] overflow-hidden rounded-sm border bg-[#f1f0ea] transition ${
                          isCover ? 'ring-2 ring-[#172F3B] border-transparent' : 'border-[#d9ded9]'
                        }`}
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />

                        {/* New Badge */}
                        <div className="absolute bottom-1.5 left-1.5 rounded bg-white/90 px-1 py-0.2 text-[9px] font-semibold text-[#526b4d] shadow">
                          New
                        </div>

                        {/* Cover Badge */}
                        {isCover && (
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded bg-[#172F3B] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow">
                            <Star size={10} className="fill-white" />
                            <span>Cover</span>
                          </div>
                        )}

                        {/* Overlay Controls */}
                        <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-black/20 to-black/60 p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <div className="flex justify-between items-center">
                            {!isCover ? (
                              <button
                                type="button"
                                onClick={() => setCover('new', item.id)}
                                className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-[#172F3B] hover:bg-white shadow"
                                title="Set as cover photo"
                              >
                                Set cover
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => removeNewFile(item.id)}
                              className="rounded bg-red-600/90 p-1 text-white hover:bg-red-700 shadow"
                              title="Remove photo"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {/* Reordering Controls */}
                          <div className="flex justify-between items-center text-white">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveNewFile(idx, 'left')}
                              className="rounded bg-black/60 p-1 hover:bg-black/80 disabled:opacity-30"
                              title="Move photo left"
                            >
                              <ArrowLeft size={12} />
                            </button>
                            <span className="text-[9px] text-white/80">
                              #{existingImages.length + idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={idx === newFiles.length - 1}
                              onClick={() => moveNewFile(idx, 'right')}
                              className="rounded bg-black/60 p-1 hover:bg-black/80 disabled:opacity-30"
                              title="Move photo right"
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {saveSuccess && (
            <p role="status" className="flex items-center gap-2 border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2.5 text-sm text-[#526b4b]">
              <Check size={15} />
              {saveSuccess}
            </p>
          )}

          <div className="flex items-center gap-3 pt-4 border-t border-[#eeece6]">
            <SaveToggle
              type="submit"
              size="sm"
              status={effectiveStatus}
              onStatusChange={setStatus}
              disabled={existing ? (!hasChanges || effectiveStatus === 'loading') : effectiveStatus === 'loading'}
              idleText={existing ? 'Save changes' : 'Save property'}
              savedText="Saved"
            />
            <button
              type="button"
              onClick={handleDismiss}
              disabled={status === 'loading'}
              className="min-h-10 px-3 text-sm font-medium text-[#657579] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
            >
              {existing ? 'Discard' : 'Cancel'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
