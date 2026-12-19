-- ============================================================
-- SCRIPT NÂNG CẤP CƠ SỞ DỮ LIỆU CINEMA_DB LÊN 25 BẢNG (v2)
-- Bổ sung 3 bảng mới (idempotent - chạy nhiều lần an toàn, giữ tương thích 100% code cũ):
--   1. cities           (tách chuẩn hóa 3NF từ cinemas.city, thêm FK cinemas.city_id)
--   2. snack_categories (tách danh mục bắp nước cho snacks, thêm FK snacks.category_id)
--   3. user_favorites   (bảng trung gian n-n lưu phim yêu thích của người dùng)
--   4. Tái tạo lịch chiếu phủ toàn bộ 31 ngày tháng 12 (01/12 đến 31/12)
--
-- Cách chạy an toàn (tránh lỗi font tiếng Việt trên Windows):
--   docker cp data/update_database_v2.sql cinema-postgres:/tmp/update_database_v2.sql
--   docker exec -i cinema-postgres psql -U postgres -d cinema_db -f /tmp/update_database_v2.sql
--   docker exec -i cinema-postgres rm /tmp/update_database_v2.sql
--   docker exec -i cinema-redis redis-cli FLUSHDB
-- ============================================================

BEGIN;

SET client_encoding = 'UTF8';

-- ============================================================
-- 1. BẢNG CITIES (NHÓM RẠP & PHÒNG CHIẾU: 4 -> 5 BẢNG)
-- ============================================================

CREATE TABLE IF NOT EXISTS cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nạp toàn bộ tỉnh/thành hiện có từ bảng cinemas
INSERT INTO cities (id, name)
SELECT gen_random_uuid(), TRIM(c.city)
FROM cinemas c
WHERE c.city IS NOT NULL AND TRIM(c.city) <> ''
GROUP BY TRIM(c.city)
ON CONFLICT (name) DO NOTHING;

-- Gán mã code chuẩn cho các thành phố lớn (tùy chọn)
UPDATE cities SET code = 'HCM' WHERE name = 'Hồ Chí Minh' AND code IS NULL;
UPDATE cities SET code = 'HN'  WHERE name = 'Hà Nội'      AND code IS NULL;
UPDATE cities SET code = 'DN'  WHERE name = 'Đà Nẵng'     AND code IS NULL;
UPDATE cities SET code = 'HP'  WHERE name = 'Hải Phòng'   AND code IS NULL;
UPDATE cities SET code = 'CT'  WHERE name = 'Cần Thơ'     AND code IS NULL;

-- Thêm cột khóa ngoại city_id vào cinemas (giữ nguyên cột city để không phá vỡ code hiện tại)
ALTER TABLE cinemas
ADD COLUMN IF NOT EXISTS city_id UUID NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_cinemas_city_id'
    ) THEN
        ALTER TABLE cinemas
        ADD CONSTRAINT fk_cinemas_city_id
        FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cinemas_city_id ON cinemas(city_id);

-- Đồng bộ dữ liệu cinemas.city_id theo cities.name
UPDATE cinemas c
SET city_id = ct.id
FROM cities ct
WHERE c.city IS NOT NULL
  AND LOWER(TRIM(c.city)) = LOWER(TRIM(ct.name))
  AND (c.city_id IS NULL OR c.city_id <> ct.id);

-- ============================================================
-- 2. BẢNG SNACK_CATEGORIES (NHÓM BẮP NƯỚC: 3 -> 4 BẢNG)
-- ============================================================

CREATE TABLE IF NOT EXISTS snack_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT NULL,
    display_order INT NOT NULL DEFAULT 0,
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_snack_categories_deleted_at ON snack_categories(deleted_at);

-- Seed 4 danh mục chuẩn khớp với bộ lọc trên AdminSnacks.jsx
INSERT INTO snack_categories (id, name, description, display_order)
VALUES
    ('00000010-0000-0000-0000-000000000001'::uuid, 'Combo',      'Combo tiết kiệm gồm bắp và nước',       1),
    ('00000010-0000-0000-0000-000000000002'::uuid, 'Bắp rang',   'Các loại bắp rang bơ, caramel, phô mai', 2),
    ('00000010-0000-0000-0000-000000000003'::uuid, 'Nước uống',  'Nước ngọt có gas, trà sữa, nước suối',   3),
    ('00000010-0000-0000-0000-000000000004'::uuid, 'Đồ ăn nhẹ',  'Snack, hot dog, nachos, kẹo, bánh mì',   4)
ON CONFLICT (name) DO NOTHING;

-- Thêm cột khóa ngoại category_id vào snacks
ALTER TABLE snacks
ADD COLUMN IF NOT EXISTS category_id UUID NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_snacks_category_id'
    ) THEN
        ALTER TABLE snacks
        ADD CONSTRAINT fk_snacks_category_id
        FOREIGN KEY (category_id) REFERENCES snack_categories(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_snacks_category_id ON snacks(category_id);

-- Tự động phân loại snacks.category_id theo tên món
UPDATE snacks s
SET category_id = CASE
    WHEN s.name ILIKE '%combo%' THEN (SELECT id FROM snack_categories WHERE name = 'Combo' LIMIT 1)
    WHEN s.name ILIKE '%bắp%' OR s.name ILIKE '%pop%corn%' THEN (SELECT id FROM snack_categories WHERE name = 'Bắp rang' LIMIT 1)
    WHEN s.name ILIKE '%nước%' OR s.name ILIKE '%trà%' OR s.name ILIKE '%coca%' OR s.name ILIKE '%pepsi%' THEN (SELECT id FROM snack_categories WHERE name = 'Nước uống' LIMIT 1)
    ELSE (SELECT id FROM snack_categories WHERE name = 'Đồ ăn nhẹ' LIMIT 1)
END
WHERE s.category_id IS NULL;

-- ============================================================
-- 3. BẢNG USER_FAVORITES (NHÓM NGƯỜI DÙNG: 3 -> 4 BẢNG)
-- ============================================================

CREATE TABLE IF NOT EXISTS user_favorites (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_id UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_user_favorites_movie_id ON user_favorites(movie_id);

-- Seed dữ liệu mẫu phim yêu thích cho 10 khách hàng demo đầu tiên (3 phim/người)
INSERT INTO user_favorites (user_id, movie_id, created_at)
SELECT u.id, m.id, now()
FROM (
    SELECT id FROM users WHERE email LIKE 'khachhang%@example.com' ORDER BY email LIMIT 10
) u
CROSS JOIN (
    SELECT id FROM movies WHERE deleted_at IS NULL ORDER BY rating_score DESC NULLS LAST, id LIMIT 3
) m
ON CONFLICT (user_id, movie_id) DO NOTHING;

-- ============================================================
-- 4. TÁI TẠO LỊCH CHIẾU PHỦ TOÀN BỘ THÁNG 12 (01/12 ĐẾN 31/12)
-- ============================================================

-- Xóa các suất chiếu cũ chưa có vé đặt (giữ nguyên các suất đã phát sinh vé)
DELETE FROM showtimes
WHERE id NOT IN (
    SELECT DISTINCT ss.showtime_id
    FROM showtimeseats ss
    JOIN tickets t ON t.showtime_seat_id = ss.id
);

CREATE TEMP TABLE temp_v2_audis AS
SELECT
    a.id AS auditorium_id,
    c.id AS cinema_id,
    dense_rank() OVER (ORDER BY c.id)::int AS cinema_no,
    CASE WHEN a.name = 'Phòng 1' THEN 1 ELSE 2 END AS room_no,
    a.hall_type
FROM auditoriums a
JOIN cinemas c ON a.cinema_id = c.id
WHERE a.deleted_at IS NULL AND c.deleted_at IS NULL;

CREATE TEMP TABLE temp_v2_room_slots AS
SELECT room_no, slot_no, slot_time FROM (VALUES
    (1, 1, TIME '08:30:00'),
    (1, 2, TIME '11:15:00'),
    (1, 3, TIME '14:00:00'),
    (1, 4, TIME '16:45:00'),
    (1, 5, TIME '19:30:00'),
    (1, 6, TIME '22:15:00'),
    (2, 1, TIME '09:15:00'),
    (2, 2, TIME '12:00:00'),
    (2, 3, TIME '14:45:00'),
    (2, 4, TIME '17:30:00'),
    (2, 5, TIME '20:15:00'),
    (2, 6, TIME '23:00:00')
) AS s(room_no, slot_no, slot_time);

CREATE TEMP TABLE temp_v2_movies AS
SELECT
    id AS movie_id,
    COALESCE(duration_min, 100) AS duration_min,
    row_number() OVER (ORDER BY id) AS movie_no
FROM movies
WHERE deleted_at IS NULL;

-- Phân bổ phim cho cả 31 ngày tháng 12 (01/12 -> 31/12)
CREATE TEMP TABLE temp_v2_day_movies AS
SELECT
    d.day_offset,
    row_number() OVER (PARTITION BY d.day_offset ORDER BY sub.ptype, sub.movie_no) AS rn,
    sub.movie_no
FROM generate_series(0, 30) d(day_offset)
CROSS JOIN LATERAL (
    SELECT 1 AS ptype, m AS movie_no FROM generate_series(1, 4) m
    UNION ALL
    SELECT 2 AS ptype, (((d.day_offset * 3 + i) % 92) + 5) AS movie_no FROM generate_series(0, 15) i
    UNION ALL
    SELECT 3 AS ptype, 97 + ((d.day_offset + k) % 4) AS movie_no FROM generate_series(0, 3) k
    WHERE EXTRACT(DOW FROM make_date(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int, 12, 1) + d.day_offset) IN (0, 5, 6)
) sub;

CREATE TEMP TABLE temp_v2_day_counts AS
SELECT day_offset, COUNT(*) AS total_movies_in_day
FROM temp_v2_day_movies
GROUP BY day_offset;

CREATE TEMP TABLE temp_v2_new_showtimes AS
SELECT
    gen_random_uuid() AS id,
    m.movie_id,
    a.auditorium_id,
    d.day_offset,
    ((make_date(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int, 12, 1) + d.day_offset) + s.slot_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start_time,
    (((make_date(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int, 12, 1) + d.day_offset) + s.slot_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + (m.duration_min || ' minutes')::interval) AS end_time,
    CASE
      WHEN a.hall_type = 'IMAX' THEN 120000
      WHEN a.hall_type = 'GOLDCLASS' THEN 150000
      WHEN a.hall_type = '3D' THEN 95000
      ELSE 75000
    END::numeric AS base_price,
    'scheduled'::varchar(20) AS status
FROM generate_series(0, 30) AS d(day_offset)
JOIN temp_v2_day_counts dc ON dc.day_offset = d.day_offset
CROSS JOIN temp_v2_audis a
JOIN temp_v2_room_slots s ON a.room_no = s.room_no
JOIN temp_v2_day_movies dm ON dm.day_offset = d.day_offset
     AND dm.rn = (((a.cinema_no * 3 + a.room_no * 5 + s.slot_no * 7) % dc.total_movies_in_day) + 1)
JOIN temp_v2_movies m ON m.movie_no = dm.movie_no;

INSERT INTO showtimes (id, movie_id, auditorium_id, start_time, end_time, base_price, status)
SELECT t.id, t.movie_id, t.auditorium_id, t.start_time, t.end_time, t.base_price, t.status
FROM temp_v2_new_showtimes t
WHERE NOT EXISTS (
    SELECT 1 FROM showtimes ex
    WHERE ex.auditorium_id = t.auditorium_id
      AND ex.status <> 'cancelled'
      AND tstzrange(ex.start_time, ex.end_time) && tstzrange(t.start_time, t.end_time)
);

INSERT INTO showtimeseats (id, showtime_id, seat_id, status)
SELECT
    gen_random_uuid(),
    t.id,
    se.id,
    CASE
      WHEN (make_date(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int, 12, 1) + t.day_offset)
           BETWEEN (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
               AND ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1)
       AND se.seat_code IN ('D4','D5','E4','E5','C3','C4','C5') THEN 'reserved'
      ELSE 'available'
    END
FROM temp_v2_new_showtimes t
JOIN seats se ON se.auditorium_id = t.auditorium_id
WHERE EXISTS (SELECT 1 FROM showtimes st WHERE st.id = t.id);

COMMIT;
