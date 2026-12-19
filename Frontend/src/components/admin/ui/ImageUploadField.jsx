import React, { useRef, useState } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import useUploads from '../../../api/useUploads';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default function ImageUploadField({
  value,
  onChange,
  folder = 'general',
  placeholder = 'https://...',
  disabled = false,
  inputClassName = '',
  type = 'url',
}) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('Ảnh không được vượt quá 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const res = await useUploads.uploadImage(file, folder);
      const uploadedUrl = res?.url ?? res?.data?.url;
      if (!uploadedUrl) {
        throw new Error('Không nhận được URL ảnh từ Cloudinary.');
      }
      onChange(uploadedUrl);
      toast.success('Đã tải ảnh lên Cloudinary!');
    } catch (error) {
      toast.error(error?.message || 'Không thể tải ảnh lên Cloudinary.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type={type}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled || uploading}
        className={`flex-1 ${inputClassName}`}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled || uploading}
        title="Tải ảnh từ máy lên Cloudinary"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {uploading ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            Đang tải...
          </>
        ) : (
          <>
            <Upload size={14} />
            Tải ảnh
          </>
        )}
      </button>
    </div>
  );
}
