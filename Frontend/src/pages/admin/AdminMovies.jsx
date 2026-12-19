import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Search, Plus, RefreshCw, Pencil, Trash2, Film, X,
  SlidersHorizontal, CalendarDays, Clock3, RotateCcw,
  Image as ImageIcon, AlertCircle, Loader2, Users, UserRound
} from 'lucide-react';
import toast from 'react-hot-toast';
import useMovies from '../../api/useMovies';
import useActors from '../../api/useActors';
import PageHeader from '../../components/admin/ui/PageHeader';
import TableContainer from '../../components/admin/ui/TableContainer';
import Pagination from '../../components/admin/ui/Pagination';
import EmptyState from '../../components/admin/ui/EmptyState';
import SearchableSelect from '../../components/admin/ui/SearchableSelect';
import ImageUploadField from '../../components/admin/ui/ImageUploadField';
import { ConfirmModal } from '../../components/ConfirmModal';

const MOVIE_PAGE_SIZE_OPTIONS = [10, 20, 50];
const ACTOR_PAGE_SIZE_OPTIONS = [12, 24, 50];

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'now_showing', label: 'Đang chiếu' },
  { value: 'coming_soon', label: 'Sắp chiếu' },
];

const SORT_OPTIONS = [
  { value: 'latest', label: 'Ngày phát hành mới nhất' },
  { value: 'rating', label: 'Điểm đánh giá cao' },
  { value: 'title', label: 'Tên phim A–Z' },
];

const EMPTY_FORM = {
  title: '', originalTitle: '', overview: '', durationMin: '120',
  ageRating: 'T13', status: 'coming_soon', posterUrl: '', backdropUrl: '',
  trailerUrl: '', releaseDate: '', ratingScore: '', genreIds: [], actors: [],
};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-red-500';
const filterSelectClass =
  'w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-red-500';
const labelClass = 'block text-xs font-medium text-slate-400';

function unwrapList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.Items)) return value.Items;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.data?.items)) return value.data.items;
  if (Array.isArray(value?.data?.Items)) return value.data.Items;
  return [];
}

function pageData(value) {
  const root = value?.data && !Array.isArray(value.data) ? value.data : value;
  return {
    items: unwrapList(root),
    totalItems: Number(root?.totalItems ?? root?.TotalItems ?? root?.totalCount ?? root?.TotalCount ?? unwrapList(root).length),
    totalPages: Number(root?.totalPages ?? root?.TotalPages ?? 1),
  };
}

const idOf = (item) => item?.id ?? item?.Id ?? '';
const nameOf = (item) => item?.name ?? item?.Name ?? '';
const valueOf = (item, lower, upper = lower[0].toUpperCase() + lower.slice(1)) => item?.[lower] ?? item?.[upper];
const text = (value) => (value == null ? '' : String(value));
const dateInput = (value) => (value ? String(value).slice(0, 10) : '');
const errorText = (error) => error?.response?.data?.message || error?.message || 'Đã xảy ra lỗi. Vui lòng thử lại.';

function Field({ label, children, className = '' }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

function ModalShell({ title, subtitle, onClose, children, wide = false }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <section
        className={`my-auto w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} overflow-hidden rounded-xl border border-white/10 bg-[#0d1322] shadow-2xl shadow-black/60`}
      >
        <header className="flex items-start justify-between border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function MovieModal({ movie, genres, onClose, onSave }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(movie);

  useEffect(() => {
    if (!movie) {
      setForm({ ...EMPTY_FORM, actors: [] });
      return;
    }
    const movieGenres = valueOf(movie, 'genres') || [];
    const selectedGenreIds = genres
      .filter((genre) =>
        movieGenres.some(
          (entry) => (typeof entry === 'string' ? entry : nameOf(entry)).toLowerCase() === nameOf(genre).toLowerCase()
        )
      )
      .map(idOf);
    const actors = valueOf(movie, 'actors') || [];
    setForm({
      title: text(valueOf(movie, 'title')),
      originalTitle: text(valueOf(movie, 'originalTitle')),
      overview: text(valueOf(movie, 'overview')),
      durationMin: text(valueOf(movie, 'durationMin') ?? 120),
      ageRating: text(valueOf(movie, 'ageRating') || 'T13'),
      status: text(valueOf(movie, 'status') || 'coming_soon'),
      posterUrl: text(valueOf(movie, 'posterUrl')),
      backdropUrl: text(valueOf(movie, 'backdropUrl')),
      trailerUrl: text(valueOf(movie, 'trailerUrl')),
      releaseDate: dateInput(valueOf(movie, 'releaseDate')),
      ratingScore: text(valueOf(movie, 'ratingScore')),
      genreIds: selectedGenreIds,
      actors: actors.map((actor) => ({
        actorId: text(valueOf(actor, 'actorId')),
        characterName: text(valueOf(actor, 'characterName')),
        name: text(valueOf(actor, 'name')),
        profilePath: text(valueOf(actor, 'profilePath')),
      })),
    });
  }, [movie, genres]);

  const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateActor = (index, key, value) =>
    setForm((current) => ({
      ...current,
      actors: current.actors.map((actor, i) => (i === index ? { ...actor, [key]: value } : actor)),
    }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return toast.error('Vui lòng nhập tên phim.');
    if (!Number.isFinite(Number(form.durationMin)) || Number(form.durationMin) <= 0) {
      return toast.error('Thời lượng phải lớn hơn 0 phút.');
    }
    if (!form.genreIds.length) return toast.error('Vui lòng chọn ít nhất một thể loại.');
    if (form.ratingScore !== '' && (Number(form.ratingScore) < 0 || Number(form.ratingScore) > 10)) {
      return toast.error('Điểm đánh giá phải từ 0 đến 10.');
    }
    const actorsToSave = form.actors.filter(
      (actor) =>
        actor.name.trim() || actor.profilePath.trim() || actor.characterName.trim() || actor.actorId.trim()
    );
    if (actorsToSave.some((actor) => !actor.name.trim())) {
      return toast.error('Vui lòng nhập tên cho từng diễn viên.');
    }
    const payload = {
      title: form.title.trim(),
      originalTitle: form.originalTitle.trim() || null,
      overview: form.overview.trim() || null,
      durationMin: Number(form.durationMin),
      ageRating: form.ageRating || null,
      status: form.status,
      posterUrl: form.posterUrl.trim() || null,
      backdropUrl: form.backdropUrl.trim() || null,
      trailerUrl: form.trailerUrl.trim() || null,
      releaseDate: form.releaseDate || null,
      ratingScore: form.ratingScore === '' ? null : Number(form.ratingScore),
      genreIds: form.genreIds,
      actors: actorsToSave.map((actor) => ({
        actorId: actor.actorId.trim() || null,
        name: actor.name.trim(),
        profilePath: actor.profilePath.trim() || null,
        characterName: actor.characterName.trim() || null,
      })),
    };
    setSaving(true);
    try {
      await onSave(payload);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={isEdit ? 'Chỉnh sửa phim' : 'Thêm phim mới'}
      subtitle={isEdit ? 'Cập nhật thông tin chi tiết, thể loại và dàn diễn viên.' : 'Điền đầy đủ thông tin để thêm phim vào hệ thống.'}
      onClose={() => !saving && onClose()}
      wide
    >
      <form onSubmit={submit} className="max-h-[calc(100vh-140px)] space-y-5 overflow-y-auto p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên phim *">
            <input
              className={inputClass}
              value={form.title}
              onChange={(e) => setValue('title', e.target.value)}
              required
              maxLength={200}
              placeholder="Nhập tên phim"
            />
          </Field>
          <Field label="Tên gốc">
            <input
              className={inputClass}
              value={form.originalTitle}
              onChange={(e) => setValue('originalTitle', e.target.value)}
              placeholder="Original title"
            />
          </Field>
          <Field label="Thời lượng (phút) *">
            <input
              className={inputClass}
              type="number"
              min="1"
              max="600"
              value={form.durationMin}
              onChange={(e) => setValue('durationMin', e.target.value)}
              required
            />
          </Field>
          <Field label="Phân loại độ tuổi">
            <select className={inputClass} value={form.ageRating} onChange={(e) => setValue('ageRating', e.target.value)}>
              <option value="P">P — Phổ biến</option>
              <option value="K">K</option>
              <option value="T13">T13</option>
              <option value="T16">T16</option>
              <option value="T18">T18</option>
              <option value="C">C</option>
            </select>
          </Field>
          <Field label="Trạng thái">
            <select className={inputClass} value={form.status} onChange={(e) => setValue('status', e.target.value)}>
              <option value="coming_soon">Sắp chiếu</option>
              <option value="now_showing">Đang chiếu</option>
            </select>
          </Field>
          <Field label="Ngày phát hành">
            <input
              className={`${inputClass} [color-scheme:dark] cursor-pointer`}
              type="date"
              value={form.releaseDate}
              onChange={(e) => setValue('releaseDate', e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
            />
          </Field>
          <Field label="Điểm đánh giá (0–10)">
            <input
              className={inputClass}
              type="number"
              min="0"
              max="10"
              step="0.1"
              value={form.ratingScore}
              onChange={(e) => setValue('ratingScore', e.target.value)}
              placeholder="8.5"
            />
          </Field>
          <Field label="URL poster">
            <ImageUploadField
              value={form.posterUrl}
              onChange={(url) => setValue('posterUrl', url)}
              folder="movies"
              inputClassName={inputClass}
            />
          </Field>
          <Field label="URL ảnh nền" className="sm:col-span-2">
            <ImageUploadField
              value={form.backdropUrl}
              onChange={(url) => setValue('backdropUrl', url)}
              folder="movies"
              inputClassName={inputClass}
            />
          </Field>
          <Field label="URL trailer" className="sm:col-span-2">
            <input
              className={inputClass}
              type="url"
              value={form.trailerUrl}
              onChange={(e) => setValue('trailerUrl', e.target.value)}
              placeholder="https://..."
            />
          </Field>
          <Field label="Nội dung phim" className="sm:col-span-2">
            <textarea
              className={`${inputClass} min-h-24 resize-y`}
              value={form.overview}
              onChange={(e) => setValue('overview', e.target.value)}
              rows={3}
              placeholder="Tóm tắt nội dung phim..."
            />
          </Field>
        </div>

        <section className="rounded-lg border border-white/10 bg-zinc-950/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Thể loại *</h3>
              <p className="mt-0.5 text-xs text-slate-400">Chọn một hoặc nhiều thể loại cho phim.</p>
            </div>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              {form.genreIds.length} đã chọn
            </span>
          </div>
          {!genres.length ? (
            <p className="text-sm text-amber-300">Không tải được danh sách thể loại từ API.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {genres.map((genre) => {
                const id = idOf(genre);
                const checked = form.genreIds.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      setValue('genreIds', checked ? form.genreIds.filter((x) => x !== id) : [...form.genreIds, id])
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      checked
                        ? 'border-primary bg-primary/15 text-white'
                        : 'border-white/10 text-slate-400 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {checked ? '✓ ' : '+ '}
                    {nameOf(genre)}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-white/10 bg-zinc-950/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-white">Diễn viên</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Nhập tên, ảnh đại diện và vai diễn. Diễn viên đã có sẽ được tự động liên kết.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setValue('actors', [...form.actors, { actorId: '', name: '', profilePath: '', characterName: '' }])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:border-primary hover:text-primary cursor-pointer"
            >
              <Plus size={14} /> Thêm diễn viên
            </button>
          </div>

          {!form.actors.length ? (
            <p className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-slate-500">
              Chưa có diễn viên. Bấm &ldquo;Thêm diễn viên&rdquo; để nhập thông tin.
            </p>
          ) : (
            <div className="space-y-3">
              {form.actors.map((actor, index) => (
                <div
                  key={actor.actorId || index}
                  className="grid gap-3 rounded-lg border border-white/10 bg-zinc-900/40 p-3 sm:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1fr_auto]"
                >
                  <Field label="Tên diễn viên *">
                    <input
                      className={inputClass}
                      value={actor.name}
                      onChange={(e) => updateActor(index, 'name', e.target.value)}
                      placeholder="Họ tên diễn viên"
                    />
                  </Field>
                  <Field label="Link ảnh đại diện">
                    <input
                      className={inputClass}
                      value={actor.profilePath}
                      onChange={(e) => updateActor(index, 'profilePath', e.target.value)}
                      placeholder="https://..."
                    />
                  </Field>
                  <Field label="Vai diễn">
                    <input
                      className={inputClass}
                      value={actor.characterName}
                      onChange={(e) => updateActor(index, 'characterName', e.target.value)}
                      placeholder="Tên nhân vật"
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => setValue('actors', form.actors.filter((_, i) => i !== index))}
                    className="self-end rounded-lg border border-white/10 p-2 text-red-400 transition hover:border-red-400/40 hover:bg-red-500/10 cursor-pointer"
                    aria-label="Xóa diễn viên"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dull cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            {isEdit ? 'Lưu thay đổi' : 'Tạo phim'}
          </button>
        </footer>
      </form>
    </ModalShell>
  );
}

function ActorModal({ actor, onClose, onSave }) {
  const [name, setName] = useState(actor ? nameOf(actor) : '');
  const [profilePath, setProfilePath] = useState(actor ? valueOf(actor, 'profilePath') || '' : '');
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(actor);

  const submit = async (e) => {
    e.preventDefault();
    const normalizedName = name.trim();
    if (!normalizedName) return toast.error('Vui lòng nhập tên diễn viên.');
    setSaving(true);
    try {
      await onSave({
        name: normalizedName,
        profilePath: profilePath.trim() || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={isEdit ? 'Chỉnh sửa diễn viên' : 'Thêm diễn viên mới'}
      subtitle={isEdit ? 'Cập nhật hồ sơ diễn viên.' : 'Tạo hồ sơ nghệ sĩ mới trong hệ thống.'}
      onClose={() => !saving && onClose()}
    >
      <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
        <Field label="Tên diễn viên *">
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={150}
            placeholder="Nhập tên diễn viên"
          />
        </Field>
        <Field label="URL ảnh đại diện">
          <input
            className={inputClass}
            type="url"
            value={profilePath}
            onChange={(e) => setProfilePath(e.target.value)}
            placeholder="https://..."
          />
        </Field>
        {profilePath && (
          <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-zinc-950 p-3">
            <img
              src={profilePath}
              alt="Xem trước ảnh diễn viên"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
              className="h-11 w-11 rounded-full border border-white/10 object-cover"
            />
            <p className="text-xs text-slate-400">Xem trước ảnh đại diện</p>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dull cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            {isEdit ? 'Lưu thay đổi' : 'Thêm diễn viên'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function AdminMovies() {
  const [movies, setMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [genre, setGenre] = useState('all');
  const [city, setCity] = useState('all');
  const [cinemaId, setCinemaId] = useState('all');
  const [sortBy, setSortBy] = useState('latest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [modalMovie, setModalMovie] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteMovie, setDeleteMovie] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Tab
  const [activeTab, setActiveTab] = useState('movies');

  // Genre state
  const [genreName, setGenreName] = useState('');
  const [editingGenre, setEditingGenre] = useState(null);
  const [genreToDelete, setGenreToDelete] = useState(null);
  const [savingGenre, setSavingGenre] = useState(false);
  const [deletingGenre, setDeletingGenre] = useState(false);

  // Actor state
  const [actors, setActors] = useState([]);
  const [actorLoading, setActorLoading] = useState(false);
  const [actorSearchInput, setActorSearchInput] = useState('');
  const [actorSearch, setActorSearch] = useState('');
  const [actorPage, setActorPage] = useState(1);
  const [actorPageSize, setActorPageSize] = useState(12);
  const [actorTotal, setActorTotal] = useState(0);
  const [modalActor, setModalActor] = useState(null);
  const [createActorOpen, setCreateActorOpen] = useState(false);
  const [actorToDelete, setActorToDelete] = useState(null);
  const [deletingActor, setDeletingActor] = useState(false);
  const [actorReloadKey, setActorReloadKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => { setActorSearch(actorSearchInput.trim()); setActorPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [actorSearchInput]);

  const loadLookups = useCallback(async () => {
    const [genreResult, cinemaResult] = await Promise.allSettled([useMovies.getGenres(), useMovies.getCinemas()]);
    if (genreResult.status === 'fulfilled') setGenres(unwrapList(genreResult.value));
    else toast.error(`Không tải được thể loại: ${errorText(genreResult.reason)}`);
    if (cinemaResult.status === 'fulfilled') setCinemas(unwrapList(cinemaResult.value));
    else toast.error(`Không tải được rạp: ${errorText(cinemaResult.reason)}`);
  }, []);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await useMovies.getAllMovies({
        status: status === 'all' ? undefined : status,
        search: search || undefined,
        genre: genre === 'all' ? undefined : genre,
        city: city === 'all' ? undefined : city,
        cinemaId: cinemaId === 'all' ? undefined : cinemaId,
        sortBy,
        page,
        pageSize,
      });
      const result = pageData(response);
      setMovies(result.items);
      setTotalItems(result.totalItems);
      const maxPage = Math.max(1, result.totalPages);
      if (page > maxPage) setPage(maxPage);
    } catch (error) {
      setMovies([]);
      setTotalItems(0);
      setLoadError(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [status, search, genre, city, cinemaId, sortBy, page, pageSize, reloadKey]);

  const loadActors = useCallback(async () => {
    setActorLoading(true);
    try {
      const response = await useActors.getActors({
        search: actorSearch || undefined,
        page: actorPage,
        pageSize: actorPageSize,
      });
      const result = pageData(response);
      setActors(result.items);
      setActorTotal(result.totalItems);
    } catch (error) {
      setActors([]);
      setActorTotal(0);
      toast.error(`Không tải được danh sách diễn viên: ${errorText(error)}`);
    } finally {
      setActorLoading(false);
    }
  }, [actorSearch, actorPage, actorPageSize, actorReloadKey]);

  useEffect(() => { loadLookups(); }, [loadLookups]);
  useEffect(() => { if (activeTab === 'movies') loadMovies(); }, [loadMovies, activeTab]);
  useEffect(() => { if (activeTab === 'actors') loadActors(); }, [loadActors, activeTab]);

  const cityOptions = useMemo(
    () =>
      [...new Set(cinemas.map((item) => text(valueOf(item, 'city')).trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'vi')
      ),
    [cinemas]
  );

  const filteredCinemas = useMemo(
    () =>
      cinemas.filter(
        (item) =>
          city === 'all' ||
          text(valueOf(item, 'city')).trim().localeCompare(city, 'vi', { sensitivity: 'accent' }) === 0
      ),
    [cinemas, city]
  );

  const citySelectOptions = useMemo(
    () => cityOptions.map((item) => ({ value: item, label: item })),
    [cityOptions]
  );

  const cinemaSelectOptions = useMemo(
    () =>
      filteredCinemas.map((item) => ({
        value: idOf(item),
        label: nameOf(item),
        sublabel: text(valueOf(item, 'city')).trim(),
      })),
    [filteredCinemas]
  );

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('all');
    setGenre('all');
    setCity('all');
    setCinemaId('all');
    setSortBy('latest');
    setPage(1);
  };

  const refresh = () => {
    if (activeTab === 'movies') {
      setReloadKey((key) => key + 1);
      loadLookups();
    } else if (activeTab === 'genres') {
      loadLookups();
    } else {
      setActorReloadKey((key) => key + 1);
    }
  };

  const saveMovie = async (payload) => {
    try {
      if (modalMovie) {
        await useMovies.updateMovie(idOf(modalMovie), payload);
        toast.success('Đã cập nhật phim.');
      } else {
        await useMovies.createMovie(payload);
        toast.success('Đã thêm phim mới.');
      }
      setCreateOpen(false);
      setModalMovie(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const confirmDelete = async () => {
    if (!deleteMovie) return;
    setDeleting(true);
    try {
      await useMovies.deleteMovie(idOf(deleteMovie));
      toast.success('Đã xóa phim.');
      setDeleteMovie(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setDeleting(false);
    }
  };

  const saveGenre = async (event) => {
    event.preventDefault();
    const normalizedName = genreName.trim();
    if (!normalizedName) {
      toast.error('Vui lòng nhập tên thể loại.');
      return;
    }
    setSavingGenre(true);
    try {
      if (editingGenre) {
        await useMovies.updateGenre(idOf(editingGenre), { name: normalizedName });
        toast.success('Đã cập nhật thể loại.');
      } else {
        await useMovies.createGenre({ name: normalizedName });
        toast.success('Đã thêm thể loại mới.');
      }
      setGenreName('');
      setEditingGenre(null);
      await loadLookups();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSavingGenre(false);
    }
  };

  const confirmDeleteGenre = async () => {
    if (!genreToDelete) return;
    setDeletingGenre(true);
    try {
      await useMovies.deleteGenre(idOf(genreToDelete));
      toast.success('Đã xóa thể loại.');
      setGenreToDelete(null);
      if (editingGenre && idOf(editingGenre) === idOf(genreToDelete)) {
        setEditingGenre(null);
        setGenreName('');
      }
      await loadLookups();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setDeletingGenre(false);
    }
  };

  const saveActor = async (payload) => {
    try {
      if (modalActor) {
        await useActors.updateActor(idOf(modalActor), payload);
        toast.success('Đã cập nhật diễn viên.');
      } else {
        await useActors.createActor(payload);
        toast.success('Đã thêm diễn viên mới.');
      }
      setCreateActorOpen(false);
      setModalActor(null);
      setActorReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const confirmDeleteActor = async () => {
    if (!actorToDelete) return;
    setDeletingActor(true);
    try {
      await useActors.deleteActor(idOf(actorToDelete));
      toast.success('Đã xóa diễn viên.');
      setActorToDelete(null);
      setActorReloadKey((k) => k + 1);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setDeletingActor(false);
    }
  };

  const pageTitle =
    activeTab === 'movies'
      ? 'Quản lý phim'
      : activeTab === 'genres'
      ? 'Quản lý thể loại'
      : 'Quản lý diễn viên';

  return (
    <main className="min-h-screen bg-zinc-950 text-white">
      <div className="mx-auto max-w-7xl space-y-2.5 px-4 py-2 sm:px-6 sm:py-3">
        <PageHeader
          title={pageTitle}
          description="Quản lý danh mục phim, thể loại và hồ sơ diễn viên trên hệ thống."
        >
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Admin Portal
          </Link>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Làm mới
          </button>
          {activeTab === 'movies' && (
            <button
              type="button"
              onClick={() => { setModalMovie(null); setCreateOpen(true); }}
              className="inline-flex items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-primary/30 transition hover:bg-primary-dull cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Thêm phim
            </button>
          )}
          {activeTab === 'actors' && (
            <button
              type="button"
              onClick={() => { setModalActor(null); setCreateActorOpen(true); }}
              className="inline-flex items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-primary/30 transition hover:bg-primary-dull cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Thêm diễn viên
            </button>
          )}
        </PageHeader>

        {/* Thanh chuyển tab đồng bộ */}
        <nav
          className="flex flex-wrap gap-1 rounded-md border border-zinc-800 bg-zinc-950/70 p-1"
          aria-label="Danh mục quản lý"
        >
          <button
            type="button"
            onClick={() => setActiveTab('movies')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'movies'
                ? 'bg-primary text-white shadow-sm shadow-primary/30'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
            }`}
          >
            <Film size={14} /> Quản lý phim
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('genres')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'genres'
                ? 'bg-primary text-white shadow-sm shadow-primary/30'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={14} /> Quản lý thể loại
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">{genres.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('actors')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'actors'
                ? 'bg-primary text-white shadow-sm shadow-primary/30'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
            }`}
          >
            <Users size={14} /> Quản lý diễn viên
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">{actorTotal}</span>
          </button>
        </nav>

        {/* TAB 1: MOVIES */}
        {activeTab === 'movies' && (
          <>
            <section className="grid gap-2.5 rounded-md border border-zinc-800 bg-zinc-950/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="relative block sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm theo tên phim..."
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-red-500"
                />
              </label>

              <select
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                aria-label="Lọc theo trạng thái"
                className={filterSelectClass}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                value={genre}
                onChange={(e) => { setGenre(e.target.value); setPage(1); }}
                aria-label="Lọc theo thể loại"
                className={filterSelectClass}
              >
                <option value="all">Tất cả thể loại</option>
                {genres.map((item) => (
                  <option key={idOf(item)} value={nameOf(item)}>
                    {nameOf(item)}
                  </option>
                ))}
              </select>

              <SearchableSelect
                value={city === 'all' ? '' : city}
                onChange={(val) => { setCity(val || 'all'); setCinemaId('all'); setPage(1); }}
                options={citySelectOptions}
                placeholder="Tất cả tỉnh / thành"
                searchPlaceholder="Tìm tỉnh / thành..."
                emptyText="Không tìm thấy tỉnh / thành"
                ariaLabel="Lọc theo tỉnh thành"
                className="w-full"
                buttonClassName="w-full max-w-none rounded-lg border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white hover:border-white/20"
              />

              <SearchableSelect
                value={cinemaId === 'all' ? '' : cinemaId}
                onChange={(val) => { setCinemaId(val || 'all'); setPage(1); }}
                options={cinemaSelectOptions}
                placeholder="Tất cả rạp"
                searchPlaceholder="Tìm cụm rạp..."
                emptyText="Không tìm thấy cụm rạp"
                ariaLabel="Lọc theo cụm rạp"
                className="w-full"
                buttonClassName="w-full max-w-none rounded-lg border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white hover:border-white/20"
              />

              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
                aria-label="Sắp xếp theo"
                className={filterSelectClass}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Đặt lại bộ lọc
              </button>
            </section>

            {loadError && (
              <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">Không tải được danh sách phim</p>
                  <p className="text-xs text-red-200/80">{loadError}</p>
                </div>
                <button type="button" onClick={refresh} className="text-xs font-semibold underline cursor-pointer">
                  Thử lại
                </button>
              </div>
            )}

            <TableContainer
              className="h-[calc(100vh-270px)] min-h-[400px]"
              isLoading={loading}
              loadingText="Đang tải dữ liệu phim..."
              pagination={
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  pageSizeOptions={MOVIE_PAGE_SIZE_OPTIONS}
                  total={totalItems}
                  itemCount={movies.length}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  disabled={loading}
                />
              }
            >
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 font-medium">Phim</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Thời lượng / Độ tuổi</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Thể loại</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Trạng thái</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Phát hành</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {movies.length === 0 && !loading ? (
                    <tr>
                      <td colSpan="6" className="p-5">
                        <EmptyState
                          title="Không tìm thấy phim phù hợp"
                          description="Thử thay đổi bộ lọc, từ khóa tìm kiếm hoặc thêm phim mới."
                        />
                      </td>
                    </tr>
                  ) : (
                    movies.map((movie) => {
                      const id = idOf(movie);
                      const title = text(valueOf(movie, 'title') || 'Chưa có tên');
                      const originalTitle = text(valueOf(movie, 'originalTitle'));
                      const poster = valueOf(movie, 'posterUrl');
                      const movieGenres = valueOf(movie, 'genres') || [];
                      const movieStatus = valueOf(movie, 'status');
                      const release = valueOf(movie, 'releaseDate');

                      return (
                        <tr key={id} className="transition hover:bg-white/[0.025]">
                          <td className="px-5 py-3">
                            <div className="flex min-w-[240px] items-center gap-3">
                              <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md border border-white/10 bg-zinc-900">
                                {poster ? (
                                  <img
                                    src={poster}
                                    alt={`Poster ${title}`}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-slate-600">
                                    <ImageIcon size={16} />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-[260px] truncate font-semibold text-white" title={title}>
                                  {title}
                                </p>
                                {originalTitle && (
                                  <p className="mt-0.5 max-w-[240px] truncate text-xs text-slate-400" title={originalTitle}>
                                    {originalTitle}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5 text-xs text-slate-300">
                              <Clock3 size={13} className="text-slate-500" />
                              {valueOf(movie, 'durationMin') ?? '—'} phút
                            </div>
                            <span className="mt-1 inline-flex rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-semibold text-slate-300">
                              {valueOf(movie, 'ageRating') || 'N/A'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex max-w-[200px] flex-wrap gap-1">
                              {movieGenres.length ? (
                                movieGenres.slice(0, 3).map((item, index) => (
                                  <span
                                    key={`${typeof item === 'string' ? item : nameOf(item)}-${index}`}
                                    className="rounded-full border border-slate-500/30 bg-slate-500/10 px-2 py-0.5 text-[11px] text-slate-300"
                                  >
                                    {typeof item === 'string' ? item : nameOf(item)}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-slate-500">Chưa phân loại</span>
                              )}
                              {movieGenres.length > 3 && (
                                <span className="text-[11px] text-slate-500">+{movieGenres.length - 3}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                                movieStatus === 'now_showing'
                                  ? 'bg-emerald-500/10 text-emerald-300'
                                  : 'bg-amber-500/10 text-amber-300'
                              }`}
                            >
                              {movieStatus === 'now_showing'
                                ? 'Đang chiếu'
                                : movieStatus === 'coming_soon'
                                ? 'Sắp chiếu'
                                : movieStatus || 'Chưa xác định'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-400">
                              <CalendarDays size={13} />
                              {release ? new Date(`${dateInput(release)}T00:00:00`).toLocaleDateString('vi-VN') : '—'}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setCreateOpen(false); setModalMovie(movie); }}
                                title="Chỉnh sửa phim"
                                aria-label={`Chỉnh sửa ${title}`}
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-300 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteMovie(movie)}
                                title="Xóa phim"
                                aria-label={`Xóa ${title}`}
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </TableContainer>
          </>
        )}

        {/* TAB 2: GENRES */}
        {activeTab === 'genres' && (
          <>
            <form
              onSubmit={saveGenre}
              className="flex flex-col gap-2.5 rounded-md border border-zinc-800 bg-zinc-950/70 p-3 sm:flex-row sm:items-end"
            >
              <label className="flex-1">
                <span className={labelClass}>
                  {editingGenre ? 'Đổi tên thể loại đang chọn' : 'Thêm thể loại mới'} *
                </span>
                <input
                  className={inputClass}
                  value={genreName}
                  onChange={(event) => setGenreName(event.target.value)}
                  placeholder="Ví dụ: Hành động, Hài, Tình cảm..."
                  maxLength={100}
                  required
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingGenre}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dull cursor-pointer disabled:opacity-60"
                >
                  {savingGenre ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                  {savingGenre ? 'Đang lưu...' : editingGenre ? 'Lưu thay đổi' : 'Thêm thể loại'}
                </button>
                {editingGenre && (
                  <button
                    type="button"
                    onClick={() => { setEditingGenre(null); setGenreName(''); }}
                    className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 cursor-pointer"
                  >
                    Hủy
                  </button>
                )}
              </div>
            </form>

            <TableContainer className="h-[calc(100vh-245px)] min-h-[380px]">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 font-medium">Tên thể loại</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Mã ID</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {genres.length === 0 ? (
                    <tr>
                      <td colSpan="3" className="p-5">
                        <EmptyState
                          title="Chưa có thể loại nào"
                          description="Thêm thể loại đầu tiên bằng biểu mẫu phía trên."
                        />
                      </td>
                    </tr>
                  ) : (
                    genres.map((item) => {
                      const id = idOf(item);
                      const isEditing = editingGenre && idOf(editingGenre) === id;
                      return (
                        <tr
                          key={id}
                          className={`transition hover:bg-white/[0.025] ${isEditing ? 'bg-primary/5' : ''}`}
                        >
                          <td className="px-5 py-3 font-semibold text-white">{nameOf(item)}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-400">
                            {id ? `${String(id).slice(0, 8)}…` : '—'}
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                title="Sửa thể loại"
                                onClick={() => { setEditingGenre(item); setGenreName(nameOf(item)); }}
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-300 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Xóa thể loại"
                                onClick={() => setGenreToDelete(item)}
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </TableContainer>
          </>
        )}

        {/* TAB 3: ACTORS */}
        {activeTab === 'actors' && (
          <>
            <section className="grid gap-3 rounded-md border border-zinc-800 bg-zinc-950/70 p-3 sm:grid-cols-[minmax(240px,1fr)_auto]">
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={actorSearchInput}
                  onChange={(e) => setActorSearchInput(e.target.value)}
                  placeholder="Tìm theo tên diễn viên..."
                  aria-label="Tìm diễn viên"
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-red-500"
                />
              </label>
              {actorSearchInput && (
                <button
                  type="button"
                  onClick={() => { setActorSearchInput(''); setActorSearch(''); setActorPage(1); }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-slate-300 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Xóa tìm kiếm
                </button>
              )}
            </section>

            <TableContainer
              className="h-[calc(100vh-235px)] min-h-[400px]"
              isLoading={actorLoading}
              loadingText="Đang tải danh sách diễn viên..."
              pagination={
                <Pagination
                  page={actorPage}
                  pageSize={actorPageSize}
                  pageSizeOptions={ACTOR_PAGE_SIZE_OPTIONS}
                  total={actorTotal}
                  itemCount={actors.length}
                  onPageChange={setActorPage}
                  onPageSizeChange={(size) => {
                    setActorPageSize(size);
                    setActorPage(1);
                  }}
                  disabled={actorLoading}
                />
              }
            >
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 font-medium">Diễn viên</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Số phim tham gia</th>
                    <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {actors.length === 0 && !actorLoading ? (
                    <tr>
                      <td colSpan="3" className="p-5">
                        <EmptyState
                          title={actorSearch ? 'Không tìm thấy diễn viên phù hợp' : 'Chưa có diễn viên nào'}
                          description='Bấm "Thêm diễn viên" ở góc trên để tạo hồ sơ diễn viên mới.'
                        />
                      </td>
                    </tr>
                  ) : (
                    actors.map((actor) => {
                      const id = idOf(actor);
                      const name = nameOf(actor);
                      const profile = valueOf(actor, 'profilePath');
                      const moviesCount = valueOf(actor, 'moviesCount') ?? 0;

                      return (
                        <tr key={id} className="transition hover:bg-white/[0.025]">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              {profile ? (
                                <img
                                  src={profile}
                                  alt={name}
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  className="h-10 w-10 shrink-0 rounded-full border border-white/10 bg-zinc-900 object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-zinc-900 text-slate-500">
                                  <UserRound size={18} />
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-white">{name}</p>
                                <p className="font-mono text-xs text-slate-500">
                                  ID: {id ? `${String(id).slice(0, 8)}…` : '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-full border border-slate-500/30 bg-slate-500/10 px-2.5 py-0.5 text-xs text-slate-300">
                              {moviesCount} phim
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setModalActor(actor); setCreateActorOpen(false); }}
                                title="Sửa diễn viên"
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-300 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setActorToDelete(actor)}
                                title="Xóa diễn viên"
                                className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </TableContainer>
          </>
        )}
      </div>

      {/* ConfirmModal dùng chung cho Xóa phim */}
      <ConfirmModal
        isOpen={Boolean(deleteMovie)}
        onCancel={() => !deleting && setDeleteMovie(null)}
        onConfirm={confirmDelete}
        isLoading={deleting}
        title="Xóa phim?"
        message={`Bạn sắp xóa "${valueOf(deleteMovie, 'title') || ''}". Phim sẽ được xóa mềm và ẩn khỏi danh sách hiển thị.`}
        confirmText="Xác nhận xóa"
        type="danger"
      />

      {/* ConfirmModal dùng chung cho Xóa thể loại */}
      <ConfirmModal
        isOpen={Boolean(genreToDelete)}
        onCancel={() => !deletingGenre && setGenreToDelete(null)}
        onConfirm={confirmDeleteGenre}
        isLoading={deletingGenre}
        title="Xóa thể loại?"
        message={`Xác nhận xóa thể loại "${nameOf(genreToDelete)}"? Nếu thể loại đang được phim sử dụng, hệ thống sẽ từ chối thao tác này.`}
        confirmText="Xác nhận xóa"
        type="danger"
      />

      {/* ConfirmModal dùng chung cho Xóa diễn viên */}
      <ConfirmModal
        isOpen={Boolean(actorToDelete)}
        onCancel={() => !deletingActor && setActorToDelete(null)}
        onConfirm={confirmDeleteActor}
        isLoading={deletingActor}
        title="Xóa diễn viên?"
        message={`Xác nhận xóa diễn viên "${nameOf(actorToDelete)}"? Nếu diễn viên đang gắn với phim, hệ thống sẽ từ chối thao tác này.`}
        confirmText="Xác nhận xóa"
        type="danger"
      />

      {/* MOVIE CREATE/EDIT MODAL */}
      {(createOpen || modalMovie) && (
        <MovieModal
          key={modalMovie ? idOf(modalMovie) : 'create'}
          movie={modalMovie}
          genres={genres}
          onClose={() => { setCreateOpen(false); setModalMovie(null); }}
          onSave={saveMovie}
        />
      )}

      {/* ACTOR CREATE/EDIT MODAL */}
      {(createActorOpen || modalActor) && (
        <ActorModal
          key={modalActor ? idOf(modalActor) : 'create-actor'}
          actor={modalActor}
          onClose={() => { setCreateActorOpen(false); setModalActor(null); }}
          onSave={saveActor}
        />
      )}
    </main>
  );
}
