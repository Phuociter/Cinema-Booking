import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Pencil, Eye, EyeOff, Plus, Loader2, Search, X, UtensilsCrossed, ChevronUp, ChevronDown } from 'lucide-react';
import axiosInstance from '../../api/axiosInstance';
import useSnacks from '../../api/useSnacks';
import PageHeader from '../../components/admin/ui/PageHeader';
import TableContainer from '../../components/admin/ui/TableContainer';
import Pagination from '../../components/admin/ui/Pagination';
import EmptyState from '../../components/admin/ui/EmptyState';
import SearchableSelect from '../../components/admin/ui/SearchableSelect';
import ImageUploadField from '../../components/admin/ui/ImageUploadField';
import { ConfirmModal } from '../../components/ConfirmModal';

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const PRICE_STEP = 10000;
const SNACK_TEXT_PATTERN = /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\s.,-]+$/u;
const SNACK_TEXT_ERROR = 'Không được chứa ký tự đặc biệt (chỉ cho phép chữ, số, khoảng trắng và dấu . , -).';

const adjustPrice = (value, delta, min = 0) => {
  const num = Number(value);
  const base = Number.isNaN(num) || value === '' ? 0 : num;
  return Math.max(min, base + delta);
};

const applySnackTextValidity = (input, value, isRequired = false) => {
  const trimmed = value.trim();
  if (!trimmed) {
    input.setCustomValidity(isRequired ? 'Vui lòng điền vào ô này.' : '');
    return;
  }
  if (!SNACK_TEXT_PATTERN.test(trimmed)) {
    input.setCustomValidity(SNACK_TEXT_ERROR);
    return;
  }
  input.setCustomValidity('');
};

const AdminSnacks = () => {
  const [cinemas, setCinemas] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCinemaId, setSelectedCinemaId] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [masterSnacks, setMasterSnacks] = useState([]);
  const [cinemaSnacks, setCinemaSnacks] = useState([]);
  const [loading, setLoading] = useState(false);

  // Edit modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingSnack, setEditingSnack] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Toggle confirm modal
  const [targetSnack, setTargetSnack] = useState(null);
  const [isToggling, setIsToggling] = useState(false);

  // Add modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [addMode, setAddMode] = useState('existing');
  const [addFormData, setAddFormData] = useState({
    cinemaId: '',
    masterSnackId: '',
    name: '',
    categoryId: '',
    description: '',
    price: '',
    imageUrl: '',
  });

  const fetchCinemas = async () => {
    try {
      const res = await axiosInstance.get('/cinemas');
      const list = Array.isArray(res) ? res : res?.data || [];
      setCinemas(list);
      if (list.length > 0) {
        setSelectedCinemaId((prev) => prev || list[0].id);
      }
    } catch {
      toast.error('Không thể tải danh sách rạp từ hệ thống!');
    }
  };

  const fetchMasterSnacks = async () => {
    try {
      const [res, catRes] = await Promise.all([
        axiosInstance.get('/snacks'),
        axiosInstance.get('/snack-categories').catch(() => []),
      ]);
      setMasterSnacks(Array.isArray(res) ? res : res?.data || []);
      setCategories(Array.isArray(catRes) ? catRes : catRes?.data || []);
    } catch {
      toast.error('Không thể tải dữ liệu kho tổng!');
    }
  };

  const fetchCinemaSnacks = async (cinemaId = selectedCinemaId) => {
    if (!cinemaId) return;
    setLoading(true);
    try {
      const data = await useSnacks.getAdminCinemaSnacks(cinemaId);
      setCinemaSnacks(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Không thể tải thực đơn bắp nước của rạp!');
      setCinemaSnacks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCinemas();
    fetchMasterSnacks();
  }, []);

  useEffect(() => {
    if (selectedCinemaId) {
      fetchCinemaSnacks(selectedCinemaId);
    } else {
      setCinemaSnacks([]);
    }
    setFilterCategory('all');
    setSearchQuery('');
    setPage(1);
  }, [selectedCinemaId]);

  useEffect(() => {
    setPage(1);
  }, [filterCategory, searchQuery, pageSize]);

  const filteredSnacks = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return cinemaSnacks.filter((snack) => {
      const matchCategory = filterCategory === 'all' || snack.categoryId === filterCategory;
      const matchSearch =
        !keyword ||
        snack.name?.toLowerCase().includes(keyword) ||
        snack.description?.toLowerCase().includes(keyword);
      return matchCategory && matchSearch;
    });
  }, [cinemaSnacks, filterCategory, searchQuery]);

  const paginatedSnacks = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSnacks.slice(start, start + pageSize);
  }, [filteredSnacks, page, pageSize]);

  const selectedCinemaName = useMemo(
    () => cinemas.find((c) => c.id === selectedCinemaId)?.name || '',
    [cinemas, selectedCinemaId]
  );

  const cinemaOptions = useMemo(
    () =>
      cinemas.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.city || undefined,
      })),
    [cinemas]
  );

  const masterSnackOptions = useMemo(
    () =>
      masterSnacks.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.categoryName || 'Chưa phân loại',
      })),
    [masterSnacks]
  );

  const handleConfirmToggle = async () => {
    if (!targetSnack || !selectedCinemaId || isToggling) return;
    setIsToggling(true);
    try {
      await useSnacks.updateCinemaSnack(selectedCinemaId, targetSnack.snackId, {
        price: Number(targetSnack.price),
        isAvailable: !targetSnack.isAvailable,
      });
      await fetchCinemaSnacks(selectedCinemaId);
      toast.success(targetSnack.isAvailable ? 'Đã tạm ngừng bán món!' : 'Đã mở bán lại món!');
      setTargetSnack(null);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Không thể cập nhật trạng thái món!');
    } finally {
      setIsToggling(false);
    }
  };

  const handleOpenEditModal = (snack) => {
    setEditingSnack({
      ...snack,
      categoryId: snack.categoryId || '',
    });
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async (event) => {
    event.preventDefault();
    if (!editingSnack || !selectedCinemaId || isSaving) return;
    if (!editingSnack.name?.trim()) return toast.error('Vui lòng nhập tên món!');
    if (!SNACK_TEXT_PATTERN.test(editingSnack.name.trim())) return toast.error(`Tên món: ${SNACK_TEXT_ERROR}`);
    if (editingSnack.description?.trim() && !SNACK_TEXT_PATTERN.test(editingSnack.description.trim())) {
      return toast.error(`Mô tả: ${SNACK_TEXT_ERROR}`);
    }
    if (Number(editingSnack.price) < 0 || Number.isNaN(Number(editingSnack.price))) {
      return toast.error('Giá bán không hợp lệ!');
    }

    setIsSaving(true);
    try {
      await useSnacks.updateSnack(editingSnack.snackId, {
        id: editingSnack.snackId,
        name: editingSnack.name.trim(),
        categoryId: editingSnack.categoryId || null,
        imageUrl: editingSnack.imageUrl?.trim() || null,
        description: editingSnack.description?.trim() || null,
      });
      await useSnacks.updateCinemaSnack(selectedCinemaId, editingSnack.snackId, {
        price: Number(editingSnack.price),
        isAvailable: Boolean(editingSnack.isAvailable),
      });
      await Promise.all([fetchCinemaSnacks(selectedCinemaId), fetchMasterSnacks()]);
      toast.success('Cập nhật thông tin món thành công!');
      setIsEditModalOpen(false);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Không thể cập nhật thông tin món!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenAddModal = () => {
    setAddFormData({
      cinemaId: selectedCinemaId || cinemas[0]?.id || '',
      masterSnackId: '',
      name: '',
      categoryId: categories[0]?.id || '',
      description: '',
      price: '',
      imageUrl: '',
    });
    setAddMode('existing');
    setIsAddModalOpen(true);
  };

  const handleConfirmAdd = async (event) => {
    event.preventDefault();
    if (!addFormData.cinemaId) return toast.error('Vui lòng chọn cụm rạp!');
    if (addMode === 'existing' && !addFormData.masterSnackId) return toast.error('Vui lòng chọn món từ kho!');
    if (addMode === 'new' && !addFormData.name?.trim()) return toast.error('Vui lòng nhập tên món mới!');
    if (addMode === 'new' && !SNACK_TEXT_PATTERN.test(addFormData.name.trim())) {
      return toast.error(`Tên món: ${SNACK_TEXT_ERROR}`);
    }
    if (addMode === 'new' && addFormData.description?.trim() && !SNACK_TEXT_PATTERN.test(addFormData.description.trim())) {
      return toast.error(`Mô tả: ${SNACK_TEXT_ERROR}`);
    }
    const parsedPrice = Number(addFormData.price);
    if (!addFormData.price || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      return toast.error('Vui lòng nhập giá bán hợp lệ!');
    }

    setIsAdding(true);
    try {
      let snackId = addFormData.masterSnackId;
      if (addMode === 'new') {
        const created = await useSnacks.createSnack({
          name: addFormData.name.trim(),
          categoryId: addFormData.categoryId || null,
          imageUrl: addFormData.imageUrl?.trim() || null,
          description: addFormData.description?.trim() || null,
        });
        snackId = created?.id;
        if (!snackId) throw new Error('Không nhận được mã món mới từ máy chủ.');
      }

      await useSnacks.addSnackToCinema(addFormData.cinemaId, {
        snackId,
        price: parsedPrice,
      });

      if (addMode === 'new') {
        await fetchMasterSnacks();
      }
      if (addFormData.cinemaId === selectedCinemaId) {
        await fetchCinemaSnacks(selectedCinemaId);
      }

      toast.success('Thêm món vào rạp thành công!');
      setIsAddModalOpen(false);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể thêm món vào rạp!');
    } finally {
      setIsAdding(false);
    }
  };

  const handleMasterSnackSelect = (masterId) => {
    const found = masterSnacks.find((s) => s.id === masterId);
    if (found) {
      setAddFormData((prev) => ({
        ...prev,
        masterSnackId: masterId,
        name: found.name || '',
        categoryId: found.categoryId || '',
        description: found.description || '',
        imageUrl: found.imageUrl || '',
      }));
    } else {
      setAddFormData((prev) => ({ ...prev, masterSnackId: '' }));
    }
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-white">
      <div className="mx-auto max-w-7xl space-y-2.5 px-4 py-2 sm:px-6 sm:py-3">
        <PageHeader
          title="Quản lý bắp nước"
          description="Cấu hình danh mục, giá bán và trạng thái món ăn cho từng cụm rạp."
        >
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Admin Portal
          </Link>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-primary/30 transition hover:bg-primary-dull cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Thêm món mới
          </button>
        </PageHeader>

        {/* Thanh bộ lọc đồng bộ AdminUsers */}
        <section className="grid gap-3 rounded-md border border-zinc-800 bg-zinc-950/70 p-3 md:grid-cols-[minmax(220px,1fr)_minmax(260px,1fr)_210px]">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên món hoặc mô tả..."
              className="w-full rounded-lg border border-white/10 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-red-500"
            />
          </label>

          <SearchableSelect
            value={selectedCinemaId}
            onChange={(val) => setSelectedCinemaId(val)}
            options={cinemaOptions}
            placeholder="Chọn cụm rạp để xem"
            searchPlaceholder="Tìm cụm rạp..."
            emptyText="Không tìm thấy cụm rạp"
            ariaLabel="Chọn cụm rạp"
            className="w-full"
            buttonClassName="w-full max-w-none rounded-lg border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white hover:border-white/20"
          />

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Lọc theo phân loại"
            className="rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-red-500"
          >
            <option value="all">Tất cả phân loại</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </section>

        {/* TableContainer đồng bộ 100% với AdminUsers */}
        <TableContainer
          className="h-[calc(100vh-185px)] min-h-[420px]"
          isLoading={loading}
          loadingText="Đang tải thực đơn bắp nước..."
          pagination={
            <Pagination
              page={page}
              pageSize={pageSize}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              total={filteredSnacks.length}
              itemCount={paginatedSnacks.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              disabled={loading}
            />
          }
        >
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 font-medium">Món bắp nước</th>
                <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Phân loại</th>
                <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Giá bán</th>
                <th className="sticky top-0 z-10 bg-zinc-900 px-4 py-3 font-medium">Trạng thái</th>
                <th className="sticky top-0 z-10 bg-zinc-900 px-5 py-3 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {!selectedCinemaId ? (
                <tr>
                  <td colSpan="5" className="p-5">
                    <EmptyState
                      title="Chưa chọn cụm rạp"
                      description="Vui lòng chọn một cụm rạp ở thanh bộ lọc phía trên để xem và quản lý thực đơn."
                    />
                  </td>
                </tr>
              ) : paginatedSnacks.length === 0 && !loading ? (
                <tr>
                  <td colSpan="5" className="p-5">
                    <EmptyState
                      title="Không tìm thấy món bắp nước phù hợp"
                      description="Thử đổi cụm rạp, từ khóa tìm kiếm hoặc thêm món mới vào thực đơn."
                    />
                  </td>
                </tr>
              ) : (
                paginatedSnacks.map((snack) => (
                  <tr
                    key={snack.snackId}
                    className="transition hover:bg-white/[0.025]"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex min-w-64 items-center gap-3">
                        {snack.imageUrl ? (
                          <img
                            src={snack.imageUrl}
                            alt={snack.name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-white/10 object-cover bg-zinc-900"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-slate-500">
                            <UtensilsCrossed className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{snack.name}</p>
                          <p className="truncate text-xs text-slate-400">
                            {snack.description || 'Chưa có mô tả'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center rounded-full border border-slate-500/30 bg-slate-500/10 px-2.5 py-1 text-xs text-slate-300">
                        {snack.categoryName || 'Chưa phân loại'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-white">
                      {Number(snack.price || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          snack.isAvailable
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-red-500/10 text-red-300'
                        }`}
                      >
                        {snack.isAvailable ? 'Đang kinh doanh' : 'Tạm ngừng bán'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(snack)}
                          title="Chỉnh sửa thông tin món"
                          className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-300 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTargetSnack(snack)}
                          title={snack.isAvailable ? 'Tạm ngừng bán món này' : 'Mở bán lại món này'}
                          className={`rounded-lg border border-white/10 p-2 transition cursor-pointer ${
                            snack.isAvailable
                              ? 'text-amber-300 hover:border-amber-400/40 hover:bg-amber-500/10'
                              : 'text-emerald-300 hover:border-emerald-400/40 hover:bg-emerald-500/10'
                          }`}
                        >
                          {snack.isAvailable ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableContainer>
      </div>

      {/* Modal 1: Thêm món mới (đồng bộ style AdminUsers) */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isAdding) setIsAddModalOpen(false);
          }}
        >
          <section className="my-auto w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
            <header className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Thêm món vào thực đơn rạp</h2>
                <p className="mt-1 text-sm text-slate-400">Chọn món có sẵn từ kho tổng hoặc tạo món mới.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                disabled={isAdding}
                aria-label="Đóng"
                className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={handleConfirmAdd} className="space-y-4">
              <div>
                <span className="mb-1.5 block text-sm text-slate-300">Cụm rạp áp dụng</span>
                <SearchableSelect
                  value={addFormData.cinemaId}
                  onChange={(val) => setAddFormData({ ...addFormData, cinemaId: val })}
                  options={cinemaOptions}
                  placeholder="Chọn cụm rạp áp dụng"
                  searchPlaceholder="Tìm cụm rạp..."
                  emptyText="Không tìm thấy cụm rạp"
                  ariaLabel="Cụm rạp áp dụng"
                  className="w-full"
                  buttonClassName="w-full max-w-none rounded-lg border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white hover:border-white/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-zinc-950 p-1">
                <button
                  type="button"
                  onClick={() => setAddMode('existing')}
                  className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                    addMode === 'existing'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Chọn từ kho tổng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('new');
                    setAddFormData((prev) => ({
                      ...prev,
                      masterSnackId: '',
                      name: '',
                      description: '',
                      imageUrl: '',
                    }));
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                    addMode === 'new'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Tạo món mới
                </button>
              </div>

              {addMode === 'existing' ? (
                <div>
                  <span className="mb-1.5 block text-sm text-slate-300">Chọn món có sẵn</span>
                  <SearchableSelect
                    value={addFormData.masterSnackId}
                    onChange={(val) => handleMasterSnackSelect(val)}
                    options={masterSnackOptions}
                    placeholder="Chọn món từ kho tổng"
                    searchPlaceholder="Tìm tên món hoặc phân loại..."
                    emptyText="Không tìm thấy món phù hợp"
                    ariaLabel="Chọn món có sẵn"
                    className="w-full"
                    buttonClassName="w-full max-w-none rounded-lg border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white hover:border-white/20"
                  />
                </div>
              ) : (
                <>
                  <label className="block text-sm text-slate-300">
                    Tên món mới
                    <input
                      required
                      type="text"
                      placeholder="Nhập tên món..."
                      value={addFormData.name}
                      onChange={(e) => {
                        setAddFormData({ ...addFormData, name: e.target.value });
                        applySnackTextValidity(e.target, e.target.value, true);
                      }}
                      onInvalid={(e) => applySnackTextValidity(e.target, e.target.value, true)}
                      className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none placeholder:text-slate-500 focus:border-red-500"
                    />
                  </label>
                  <label className="block text-sm text-slate-300">
                    Mô tả ngắn
                    <input
                      type="text"
                      placeholder="Mô tả thành phần combo / món ăn..."
                      value={addFormData.description}
                      onChange={(e) => {
                        setAddFormData({ ...addFormData, description: e.target.value });
                        applySnackTextValidity(e.target, e.target.value, false);
                      }}
                      onInvalid={(e) => applySnackTextValidity(e.target, e.target.value, false)}
                      className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none placeholder:text-slate-500 focus:border-red-500"
                    />
                  </label>
                </>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm text-slate-300">
                  Phân loại
                  <select
                    value={addFormData.categoryId}
                    onChange={(e) => setAddFormData({ ...addFormData, categoryId: e.target.value })}
                    disabled={addMode === 'existing'}
                    className={`mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-red-500 ${
                      addMode === 'existing' ? 'cursor-not-allowed opacity-60' : ''
                    }`}
                  >
                    <option value="">-- Chưa phân loại --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-slate-300">
                  Giá bán tại rạp (VNĐ)
                  <div className="relative mt-1.5">
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Ví dụ: 65000"
                      value={addFormData.price}
                      onChange={(e) => setAddFormData({ ...addFormData, price: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setAddFormData((prev) => ({ ...prev, price: String(adjustPrice(prev.price, PRICE_STEP, 1)) }));
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setAddFormData((prev) => ({ ...prev, price: String(adjustPrice(prev.price, -PRICE_STEP, 0)) }));
                        }
                      }}
                      className="w-full rounded-lg border border-white/10 bg-zinc-950 py-2.5 pl-3 pr-9 text-white outline-none placeholder:text-slate-500 focus:border-red-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 flex-col overflow-hidden rounded border border-white/10 bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => setAddFormData((prev) => ({ ...prev, price: String(adjustPrice(prev.price, PRICE_STEP, 1)) }))}
                        title="Tăng 10.000đ"
                        className="flex h-4 w-5 items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <ChevronUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddFormData((prev) => ({ ...prev, price: String(adjustPrice(prev.price, -PRICE_STEP, 0)) }))}
                        title="Giảm 10.000đ"
                        className="flex h-4 w-5 items-center justify-center border-t border-white/10 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </label>
              </div>

              <div>
                <label className="mb-1.5 block text-sm text-slate-300">Ảnh đại diện</label>
                <div className="mb-3">
                  <ImageUploadField
                    value={addFormData.imageUrl}
                    onChange={(url) => setAddFormData({ ...addFormData, imageUrl: url })}
                    folder="snacks"
                    type="text"
                    placeholder="Dán URL ảnh hoặc bấm Tải ảnh..."
                    disabled={addMode === 'existing'}
                    inputClassName={`rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-red-500 ${
                      addMode === 'existing' ? 'cursor-not-allowed opacity-60' : ''
                    }`}
                  />
                </div>
                <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/15 bg-zinc-950">
                  {addFormData.imageUrl ? (
                    <img src={addFormData.imageUrl} alt="Preview" className="h-full object-cover" />
                  ) : (
                    <span className="text-xs text-slate-500">Chưa có ảnh xem trước</span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isAdding}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isAdding}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dull cursor-pointer disabled:opacity-60"
                >
                  {isAdding ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Đang lưu...
                    </>
                  ) : (
                    'Thêm vào rạp'
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal 2: Chỉnh sửa thông tin món (đồng bộ style AdminUsers) */}
      {isEditModalOpen && editingSnack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isSaving) setIsEditModalOpen(false);
          }}
        >
          <section className="my-auto w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
            <header className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Chỉnh sửa thông tin món</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Cập nhật tên, giá bán và trạng thái tại {selectedCinemaName || 'rạp đang chọn'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                disabled={isSaving}
                aria-label="Đóng"
                className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={handleSaveUpdate} className="space-y-4">
              <label className="block text-sm text-slate-300">
                Tên món
                <input
                  required
                  type="text"
                  value={editingSnack.name || ''}
                  onChange={(e) => {
                    setEditingSnack({ ...editingSnack, name: e.target.value });
                    applySnackTextValidity(e.target, e.target.value, true);
                  }}
                  onInvalid={(e) => applySnackTextValidity(e.target, e.target.value, true)}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-red-500"
                />
              </label>

              <label className="block text-sm text-slate-300">
                Mô tả
                <input
                  type="text"
                  value={editingSnack.description || ''}
                  onChange={(e) => {
                    setEditingSnack({ ...editingSnack, description: e.target.value });
                    applySnackTextValidity(e.target, e.target.value, false);
                  }}
                  onInvalid={(e) => applySnackTextValidity(e.target, e.target.value, false)}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-red-500"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm text-slate-300">
                  Phân loại
                  <select
                    value={editingSnack.categoryId || ''}
                    onChange={(e) => setEditingSnack({ ...editingSnack, categoryId: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-red-500"
                  >
                    <option value="">-- Chưa phân loại --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm text-slate-300">
                  Trạng thái
                  <select
                    value={editingSnack.isAvailable ? 'true' : 'false'}
                    onChange={(e) => setEditingSnack({ ...editingSnack, isAvailable: e.target.value === 'true' })}
                    className="mt-1.5 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-red-500"
                  >
                    <option value="true">Đang kinh doanh</option>
                    <option value="false">Tạm ngừng bán</option>
                  </select>
                </label>
              </div>

              <label className="block text-sm text-slate-300">
                Giá bán áp dụng tại rạp (VNĐ)
                <div className="relative mt-1.5">
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={editingSnack.price ?? 0}
                    onChange={(e) => setEditingSnack({ ...editingSnack, price: Number(e.target.value) })}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setEditingSnack((prev) => ({ ...prev, price: adjustPrice(prev.price, PRICE_STEP, 0) }));
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setEditingSnack((prev) => ({ ...prev, price: adjustPrice(prev.price, -PRICE_STEP, 0) }));
                      }
                    }}
                    className="w-full rounded-lg border border-white/10 bg-zinc-950 py-2.5 pl-3 pr-9 text-white outline-none focus:border-red-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 flex-col overflow-hidden rounded border border-white/10 bg-zinc-900">
                    <button
                      type="button"
                      onClick={() => setEditingSnack((prev) => ({ ...prev, price: adjustPrice(prev.price, PRICE_STEP, 0) }))}
                      title="Tăng 10.000đ"
                      className="flex h-4 w-5 items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <ChevronUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSnack((prev) => ({ ...prev, price: adjustPrice(prev.price, -PRICE_STEP, 0) }))}
                      title="Giảm 10.000đ"
                      className="flex h-4 w-5 items-center justify-center border-t border-white/10 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </label>

              <div>
                <label className="mb-1.5 block text-sm text-slate-300">Ảnh đại diện</label>
                <div className="mb-3">
                  <ImageUploadField
                    value={editingSnack.imageUrl || ''}
                    onChange={(url) => setEditingSnack({ ...editingSnack, imageUrl: url })}
                    folder="snacks"
                    type="text"
                    placeholder="Dán URL ảnh hoặc bấm Tải ảnh..."
                    inputClassName="rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-red-500"
                  />
                </div>
                <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/15 bg-zinc-950">
                  {editingSnack.imageUrl ? (
                    <img src={editingSnack.imageUrl} alt="Preview" className="h-full object-cover" />
                  ) : (
                    <span className="text-xs text-slate-500">Chưa có ảnh</span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSaving}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dull cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Đang lưu...
                    </>
                  ) : (
                    'Lưu thay đổi'
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ConfirmModal dùng chung cho Ẩn / Mở bán món */}
      <ConfirmModal
        isOpen={Boolean(targetSnack)}
        onCancel={() => !isToggling && setTargetSnack(null)}
        onConfirm={handleConfirmToggle}
        isLoading={isToggling}
        title={targetSnack?.isAvailable ? 'Tạm ngừng bán món?' : 'Mở bán lại món?'}
        message={
          targetSnack?.isAvailable
            ? `Ẩn món "${targetSnack?.name}" khỏi thực đơn rạp ${selectedCinemaName}? Món này sẽ không hiển thị khi khách đặt vé.`
            : `Mở bán lại món "${targetSnack?.name}" trong thực đơn rạp ${selectedCinemaName}?`
        }
        confirmText={targetSnack?.isAvailable ? 'Tạm ngừng bán' : 'Mở bán lại'}
        type={targetSnack?.isAvailable ? 'warning' : 'info'}
      />
    </main>
  );
};

export default AdminSnacks;
