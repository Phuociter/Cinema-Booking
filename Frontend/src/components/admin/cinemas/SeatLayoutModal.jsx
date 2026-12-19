import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RotateCcw, Save } from 'lucide-react';
import AdminModal from '../ui/AdminModal';
import { useCinemas } from '../../../api/useCinemas';

const btnPrimary =
  'inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-dull cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost =
  'inline-flex items-center gap-1.5 rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const formatPrice = (val) =>
  val > 0 ? `+${Number(val).toLocaleString('vi-VN')}đ` : 'Mặc định';

export default function SeatLayoutModal({ auditorium, cinemaName, onClose }) {
  const [seats, setSeats] = useState([]);
  const [seatTypes, setSeatTypes] = useState([]);
  const [draftTypes, setDraftTypes] = useState({});
  const [activeBrushId, setActiveBrushId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!auditorium?.id) return undefined;
    let active = true;
    setIsLoading(true);
    setDraftTypes({});

    Promise.all([
      useCinemas.getSeatsByAuditoriumId(auditorium.id),
      useCinemas.getSeatTypes(),
    ])
      .then(([seatData, typeData]) => {
        if (!active) return;
        const list = Array.isArray(seatData) ? seatData : [];
        const types = Array.isArray(typeData) ? typeData : [];
        setSeats(list);
        setSeatTypes(types);
        if (types.length > 0) setActiveBrushId(types[0].id);
      })
      .catch((err) => {
        if (active) toast.error(err.message || 'Không thể tải sơ đồ ghế.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [auditorium?.id]);

  const typeMap = useMemo(
    () => new Map(seatTypes.map((t) => [t.id, t])),
    [seatTypes],
  );

  const groupedRows = useMemo(() => {
    const rows = new Map();
    for (const s of seats) {
      if (!rows.has(s.row)) rows.set(s.row, []);
      rows.get(s.row).push(s);
    }
    return [...rows.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([row, items]) => ({
        row,
        items: [...items].sort((x, y) => x.number - y.number),
      }));
  }, [seats]);

  const changedPayload = useMemo(() => {
    return Object.entries(draftTypes)
      .map(([seatId, seatTypeId]) => {
        const original = seats.find((s) => s.id === seatId);
        if (!original || original.seatTypeId === seatTypeId) return null;
        return { seatId, seatTypeId };
      })
      .filter(Boolean);
  }, [draftTypes, seats]);

  const paintSeat = (seatId) => {
    if (!activeBrushId) return;
    setDraftTypes((prev) => ({ ...prev, [seatId]: activeBrushId }));
  };

  const paintRow = (rowItems) => {
    if (!activeBrushId) return;
    setDraftTypes((prev) => {
      const next = { ...prev };
      for (const s of rowItems) next[s.id] = activeBrushId;
      return next;
    });
  };

  const handleSave = async () => {
    if (!changedPayload.length || isSaving) return;
    setIsSaving(true);
    try {
      await useCinemas.updateSeatLayout(auditorium.id, changedPayload);
      toast.success(`Đã cập nhật loại ghế cho ${changedPayload.length} ghế.`);
      const refreshed = await useCinemas.getSeatsByAuditoriumId(auditorium.id);
      setSeats(Array.isArray(refreshed) ? refreshed : []);
      setDraftTypes({});
    } catch (err) {
      toast.error(err.message || 'Không thể lưu sơ đồ ghế.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminModal
      isOpen={Boolean(auditorium)}
      onClose={() => !isSaving && onClose()}
      title={auditorium ? `Sơ đồ loại ghế - ${auditorium.name} (${cinemaName || ''})` : 'Sơ đồ loại ghế'}
      maxWidth="max-w-4xl"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-zinc-400">
            {changedPayload.length > 0
              ? `Đang có ${changedPayload.length} ghế chưa lưu`
              : 'Chọn loại ghế phía trên rồi bấm vào từng ghế hoặc tên hàng để đổi hàng loạt.'}
          </span>
          <div className="flex items-center gap-2">
            {changedPayload.length > 0 && (
              <button
                type="button"
                className={btnGhost}
                disabled={isSaving}
                onClick={() => setDraftTypes({})}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Hoàn tác
              </button>
            )}
            <button type="button" className={btnGhost} disabled={isSaving} onClick={onClose}>
              Đóng
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={isSaving || changedPayload.length === 0}
              onClick={handleSave}
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'Đang lưu...' : `Lưu sơ đồ (${changedPayload.length})`}
            </button>
          </div>
        </div>
      }
    >
      {isLoading ? (
        <p className="py-12 text-center text-xs text-zinc-400">Đang tải sơ đồ ghế...</p>
      ) : seats.length === 0 ? (
        <p className="py-12 text-center text-xs text-zinc-400">
          Phòng chiếu này chưa có bản ghi ghế vật lý nào trong cơ sở dữ liệu.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Thanh chọn cọ loại ghế */}
          <div className="flex flex-wrap items-center gap-2 rounded border border-zinc-800 bg-zinc-950 p-2.5">
            <span className="text-[11px] font-medium text-zinc-400 mr-1">Chọn loại ghế áp dụng:</span>
            {seatTypes.map((type) => {
              const selected = activeBrushId === type.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setActiveBrushId(type.id)}
                  className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition cursor-pointer ${
                    selected
                      ? 'border-primary bg-primary/15 text-white font-semibold'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-sm border border-white/20"
                    style={{ backgroundColor: type.colorCode || '#94a3b8' }}
                  />
                  <span>{type.name}</span>
                  <span className="text-[10px] text-zinc-400">({formatPrice(type.extraPrice)})</span>
                </button>
              );
            })}
          </div>

          {/* Màn hình */}
          <div className="mx-auto max-w-md rounded-full bg-zinc-800 py-1 text-center text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
            Màn hình chiếu
          </div>

          {/* Lưới ghế */}
          <div className="overflow-x-auto pb-2">
            <div className="inline-flex min-w-full flex-col items-center gap-1.5">
              {groupedRows.map(({ row, items }) => (
                <div key={row} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => paintRow(items)}
                    title={`Đổi toàn bộ hàng ${row}`}
                    className="mr-1 w-12 rounded border border-zinc-700 bg-zinc-900 py-1 text-[11px] font-semibold text-zinc-300 hover:border-primary hover:text-white cursor-pointer"
                  >
                    Hàng {row}
                  </button>
                  {items.map((seat) => {
                    const currentTypeId = draftTypes[seat.id] ?? seat.seatTypeId;
                    const typeInfo = typeMap.get(currentTypeId);
                    const isDirty = currentTypeId !== seat.seatTypeId;
                    const bgColor = typeInfo?.colorCode || seat.colorCode || '#64748b';
                    return (
                      <button
                        key={seat.id}
                        type="button"
                        onClick={() => paintSeat(seat.id)}
                        title={`${seat.row}${seat.number} - ${typeInfo?.name || seat.seatType}`}
                        className={`flex h-8 w-8 items-center justify-center rounded text-[10px] font-semibold text-zinc-950 transition cursor-pointer hover:scale-105 ${
                          isDirty ? 'ring-2 ring-white ring-offset-1 ring-offset-zinc-950' : ''
                        }`}
                        style={{ backgroundColor: bgColor }}
                      >
                        {seat.row}
                        {seat.number}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminModal>
  );
}
