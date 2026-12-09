-- ============================================================
-- SCRIPT CẬP NHẬT TOÀN DIỆN VÀ LÀM GIÀU DỮ LIỆU CINEMA_DB
-- Bao gồm:
--   1. Chuẩn hóa font tiếng Việt có dấu UTF-8 (Thể loại, Phim, Bắp nước)
--   2. Phân bổ 100 cụm rạp phủ kín trọn vẹn 34 Tỉnh / Thành phố
--   3. Cập nhật đa dạng loại phòng chiếu (2D, 3D, IMAX, GOLDCLASS)
--   4. Sinh 37,200 suất chiếu đa dạng phủ trọn toàn bộ tháng 12 (01/12 đến 31/12, nhiều khung giờ sáng/trưa/chiều/tối/đêm)
--   5. Khởi tạo toàn bộ ghế suất chiếu kèm trạng thái thực tế
--   6. Bổ sung thời hạn hết hạn cho đơn đặt vé
--   7. (v2) Nâng cấp lên 25 bảng: cities, snack_categories, user_favorites
-- Cách chạy an toàn (tránh lỗi font trên terminal Windows):
--   Cách 1 (khuyến nghị cho mọi OS):
--     docker cp data/update_database.sql cinema-postgres:/tmp/update_database.sql
--     docker exec -i cinema-postgres psql -U postgres -d cinema_db -f /tmp/update_database.sql
--   Cách 2 (CMD):
--     chcp 65001
--     docker exec -i cinema-postgres psql -U postgres -d cinema_db < data/update_database.sql
--   Cách 3 (PowerShell):
--     Get-Content -Encoding UTF8 data/update_database.sql | docker exec -i cinema-postgres psql -U postgres -d cinema_db
--   docker exec -i cinema-redis redis-cli FLUSHDB
-- ============================================================

BEGIN;

SET client_encoding = 'UTF8';

-- ============================================================
-- PHẦN 0: BỔ SUNG THỜI HẠN CHO ĐƠN ĐẶT VÉ
-- ============================================================

ALTER TABLE bookings
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

-- ============================================================
-- PHẦN 0.1: CẬP NHẬT CẤU TRÚC BẢNG USERS (HỖ TRỢ HYBRID AUTH / CLERK SSO)
-- ============================================================

-- 1. Cho phép password_hash NULL (user đăng ký qua Clerk sẽ không có password)
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- 2. Thêm cột nhận diện provider + Clerk ID (an toàn Idempotent)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'auth_provider') THEN
        ALTER TABLE users ADD COLUMN auth_provider VARCHAR(20) NOT NULL DEFAULT 'local';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'clerk_id') THEN
        ALTER TABLE users ADD COLUMN clerk_id VARCHAR(100) NULL;
    END IF;
END $$;

-- 3. Ràng buộc duy nhất clerk_id và kiểm tra có ít nhất 1 phương thức xác thực
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_users_clerk_id') THEN
        ALTER TABLE users ADD CONSTRAINT uq_users_clerk_id UNIQUE (clerk_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_has_at_least_one_auth') THEN
        ALTER TABLE users ADD CONSTRAINT chk_users_has_at_least_one_auth CHECK (
            password_hash IS NOT NULL OR clerk_id IS NOT NULL
        );
    END IF;
END $$;

-- 4. Đảm bảo đủ các Roles hệ thống (Customer, Staff, Admin)
INSERT INTO Roles (id, name)
VALUES (gen_random_uuid(), 'Customer'), 
       (gen_random_uuid(), 'Staff'), 
       (gen_random_uuid(), 'Admin')
ON CONFLICT (name) DO NOTHING;

-- 5. Đảm bảo tài khoản Admin mẫu luôn tồn tại (admin@example.com / pass: admin)
INSERT INTO Users (id, full_name, email, phone, password_hash, avatar_url, auth_provider)
SELECT 
    '0000000c-0000-0000-0000-000000000000'::uuid,
    'Quản Trị Viên',
    'admin@example.com',
    '0900000000',
    crypt('admin', gen_salt('bf')),
    'https://i.pravatar.cc/300?img=65',
    'local'
WHERE NOT EXISTS (SELECT 1 FROM Users WHERE email = 'admin@example.com');

INSERT INTO UserRoles (user_id, role_id)
SELECT u.id, r.id 
FROM Users u, Roles r 
WHERE u.email = 'admin@example.com' AND r.name = 'Admin'
ON CONFLICT DO NOTHING;

-- 6. Khởi tạo tài khoản Nhân Viên quầy rạp mẫu (staff@example.com / pass: 123456)
INSERT INTO Users (id, full_name, email, phone, password_hash, avatar_url, auth_provider)
SELECT 
    '0000000c-0000-0000-0000-000000000099'::uuid,
    'Nhân Viên Quầy Rạp',
    'staff@example.com',
    '0901234567',
    crypt('123456', gen_salt('bf')),
    'https://i.pravatar.cc/300?img=12',
    'local'
WHERE NOT EXISTS (SELECT 1 FROM Users WHERE email = 'staff@example.com');

INSERT INTO UserRoles (user_id, role_id)
SELECT u.id, r.id 
FROM Users u, Roles r 
WHERE u.email = 'staff@example.com' AND r.name = 'Staff'
ON CONFLICT DO NOTHING;

-- ============================================================
-- PHẦN 0.2: CẬP NHẬT RÀNG BUỘC SUẤT CHIẾU & ĐỒNG BỘ TRẠNG THÁI GHẾ ĐÃ BÁN
-- ============================================================

-- 1. Nâng cấp ràng buộc chống trùng lịch chiếu (loại trừ các suất đã bị hủy)
ALTER TABLE showtimes DROP CONSTRAINT IF EXISTS no_overlapping_showtimes;
ALTER TABLE showtimes 
ADD CONSTRAINT no_overlapping_showtimes 
EXCLUDE USING gist (
    auditorium_id WITH =,
    tstzrange(start_time, end_time) WITH &&
) WHERE (status <> 'cancelled');

-- 2. Đồng bộ trạng thái reserved cho tất cả ghế đã có vé thuộc đơn hàng thành công
UPDATE showtimeseats 
SET status = 'reserved' 
WHERE status = 'available' 
  AND id IN (
      SELECT t.showtime_seat_id 
      FROM tickets t 
      JOIN bookings b ON b.id = t.booking_id 
      WHERE b.status = 'success'
  );

-- ============================================================
-- PHẦN 1: CHUẨN HÓA FONT TIẾNG VIỆT UTF-8
-- ============================================================

-- 1. Bảng Genres (Thể loại phim)
UPDATE genres SET name = 'Hành Động' WHERE name LIKE 'H%nh%ng';
UPDATE genres SET name = 'Kinh Dị' WHERE name LIKE 'Kinh D%';
UPDATE genres SET name = 'Hài' WHERE name LIKE 'H_i' OR name = 'Hài';
UPDATE genres SET name = 'Tình Cảm' WHERE name LIKE 'T%nh C%m';
UPDATE genres SET name = 'Viễn Tưởng' WHERE name LIKE 'Vi%n T%ng%';
UPDATE genres SET name = 'Hoạt Hình' WHERE name LIKE 'Ho%t H%nh%';
UPDATE genres SET name = 'Chính Kịch' WHERE name LIKE 'Ch%nh K%ch%';
UPDATE genres SET name = 'Tâm Lý' WHERE name LIKE 'T%m L%';
UPDATE genres SET name = 'Phiêu Lưu' WHERE name LIKE 'Phi%u L%u%';
UPDATE genres SET name = 'Kinh Điển' WHERE name LIKE 'Kinh %i%n%';
UPDATE genres SET name = 'Tài Liệu' WHERE name LIKE 'T%i Li%u%';
UPDATE genres SET name = 'Âm Nhạc' WHERE name LIKE '%m Nh%c%';

-- 2. Bảng Movies (100 phim)
UPDATE movies m
SET 
  title = (ARRAY['Bí Ẩn','Huyền Thoại','Vô Cực','Bóng Tối','Ánh Sáng','Hồi Sinh','Định Mệnh','Giông Bão','Ẩn Số','Vực Thẳm','Cơn Ác Mộng','Đế Chế','Ký Ức','Lời Nguyền','Chân Trời','Ngọn Lửa','Cơn Bão','Giấc Mơ','Vòng Xoáy','Tia Chớp'])[((sub.n - 1) / 5)::int % 20 + 1]
          || ' ' ||
          (ARRAY['Cuối Cùng','Vĩnh Cửu','Bất Tử','Sinh Tồn','Trở Lại'])[(sub.n - 1) % 5 + 1],
  overview = 'Bộ phim số ' || sub.n || ' mang đến một câu chuyện đầy kịch tính và cảm xúc, hứa hẹn chinh phục khán giả yêu điện ảnh.'
FROM (
  SELECT 
    id, 
    substring(id::text from 25)::int AS n
  FROM movies
) sub
WHERE m.id = sub.id;

-- 2b. Bảng Directors (100 đạo diễn)
UPDATE directors d
SET name = 
    (ARRAY['Nguyễn','Trần','Lê','Phạm','Hoàng','Huỳnh','Phan','Vũ','Võ','Đặng','Bùi','Đỗ','Hồ','Ngô','Dương'])[((sub.n-1)/15)::int % 15 + 1]
    || ' ' ||
    (ARRAY['Văn An','Thị Bình','Minh Châu','Quốc Dũng','Thu Hà','Hoàng Long','Ngọc Mai','Tuấn Nam','Thanh Phong','Kim Quyên','Đức Sơn','Bảo Trâm','Việt Trung','Hải Yến','Xuân Nghi'])[(sub.n-1) % 15 + 1]
FROM (
  SELECT id, substring(id::text from 25)::int AS n
  FROM directors
) sub
WHERE d.id = sub.id;

-- 2c. Bảng Actors (100 diễn viên)
UPDATE actors a
SET name = 
    (ARRAY['Nguyễn','Trần','Lê','Phạm','Hoàng','Huỳnh','Phan','Vũ','Võ','Đặng','Bùi','Đỗ','Hồ','Ngô','Dương'])[((sub.n-1)/15)::int % 15 + 1]
    || ' ' ||
    (ARRAY['Gia Bảo','Khánh Chi','Duy Khang','Mỹ Duyên','Anh Khoa','Ngọc Lan','Bá Lộc','Thùy Linh','Hữu Nghĩa','Diễm My','Trọng Phúc','Cẩm Tú','Nhật Vy','Thế Vinh','Yến Nhi'])[(sub.n-1) % 15 + 1]
FROM (
  SELECT id, substring(id::text from 25)::int AS n
  FROM actors
) sub
WHERE a.id = sub.id;

-- 2d. Bảng MovieActors (Tên nhân vật)
UPDATE movieactors 
SET character_name = REPLACE(character_name, 'Nh?n v?t', 'Nhân vật') 
WHERE character_name LIKE 'Nh?n v?t%';

-- 3. Bảng Cinemas (100 cụm rạp phân bổ phủ kín 34 Tỉnh / Thành phố)
UPDATE cinemas c
SET
  city = (ARRAY[
    'Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Đồng Nai', 'Hải Phòng',
    'Quảng Ninh', 'Bà Rịa-Vũng Tàu', 'Bình Định', 'Bình Dương', 'Đắk Lắk', 'Trà Vinh',
    'Yên Bái', 'Vĩnh Long', 'Kiên Giang', 'Hậu Giang', 'Hà Tĩnh', 'Phú Yên',
    'Đồng Tháp', 'Bạc Liêu', 'Hưng Yên', 'Khánh Hòa', 'Kon Tum', 'Lạng Sơn',
    'Nghệ An', 'Phú Thọ', 'Quảng Ngãi', 'Sóc Trăng', 'Sơn La', 'Tây Ninh',
    'Thái Nguyên', 'Tiền Giang', 'Thừa Thiên Huế', 'Lâm Đồng',
    -- Thêm các chi nhánh tại các thành phố lớn
    'Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ',
    'Hồ Chí Minh', 'Hà Nội', 'Đồng Nai', 'Bình Dương', 'Bà Rịa-Vũng Tàu',
    'Hồ Chí Minh', 'Hà Nội', 'Khánh Hòa', 'Thừa Thiên Huế', 'Lâm Đồng',
    'Hồ Chí Minh', 'Hà Nội', 'Hồ Chí Minh', 'Hà Nội', 'Hồ Chí Minh', 'Hà Nội'
  ])[((sub.n - 1) % 55) + 1],
  name = (ARRAY['CineStar','MegaFilm','SilverScreen','MoonLight Cinema','Starlight Cinema','CineVN','Golden Screen','Skyline Cinema'])[(sub.n % 8) + 1]
         || ' ' ||
         (ARRAY[
           'Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Đồng Nai', 'Hải Phòng',
           'Quảng Ninh', 'Bà Rịa-Vũng Tàu', 'Bình Định', 'Bình Dương', 'Đắk Lắk', 'Trà Vinh',
           'Yên Bái', 'Vĩnh Long', 'Kiên Giang', 'Hậu Giang', 'Hà Tĩnh', 'Phú Yên',
           'Đồng Tháp', 'Bạc Liêu', 'Hưng Yên', 'Khánh Hòa', 'Kon Tum', 'Lạng Sơn',
           'Nghệ An', 'Phú Thọ', 'Quảng Ngãi', 'Sóc Trăng', 'Sơn La', 'Tây Ninh',
           'Thái Nguyên', 'Tiền Giang', 'Thừa Thiên Huế', 'Lâm Đồng',
           'Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ',
           'Hồ Chí Minh', 'Hà Nội', 'Đồng Nai', 'Bình Dương', 'Bà Rịa-Vũng Tàu',
           'Hồ Chí Minh', 'Hà Nội', 'Khánh Hòa', 'Thừa Thiên Huế', 'Lâm Đồng',
           'Hồ Chí Minh', 'Hà Nội', 'Hồ Chí Minh', 'Hà Nội', 'Hồ Chí Minh', 'Hà Nội'
         ])[((sub.n - 1) % 55) + 1]
         || ' - CN' || sub.n,
  address = 'Số ' || sub.n || ' đường Điện Ảnh, Quận ' || ((sub.n % 12) + 1)
FROM (
  SELECT 
    id, 
    substring(id::text from 25)::int AS n
  FROM cinemas
) sub
WHERE c.id = sub.id;

-- 4. Bảng Auditoriums (Phân bổ phòng 1 và 2, đa dạng hall_type 2D, 3D, IMAX, GOLDCLASS)
UPDATE auditoriums a
SET
  name = 'Phòng ' || CASE WHEN sub.rn % 2 = 1 THEN '1' ELSE '2' END,
  hall_type = CASE 
    WHEN sub.rn % 2 = 1 AND sub.rn % 4 = 1 THEN '2D'
    WHEN sub.rn % 2 = 1 AND sub.rn % 4 = 3 THEN 'IMAX'
    WHEN sub.rn % 2 = 0 AND sub.rn % 4 = 2 THEN '3D'
    ELSE 'GOLDCLASS'
  END
FROM (
  SELECT 
    id, 
    row_number() OVER (ORDER BY id) AS rn
  FROM auditoriums
) sub
WHERE a.id = sub.id;

-- 5. Bảng Snacks (100 món bắp nước kèm ảnh Unsplash rạp phim chuẩn)
UPDATE snacks s
SET
  name = (ARRAY['Bắp Rang Bơ','Combo Nước Ngọt','Snack Khoai Tây','Hot Dog Phô Mai','Kẹo Dẻo Trái Cây','Nachos Sốt Phô Mai','Trà Sữa Trân Châu','Nước Ngọt Có Gas','Bánh Mì Que','Pop Corn Caramel'])[(sub.n % 10) + 1]
         || ' - ' ||
         (ARRAY['Nhỏ','Vừa','Lớn','Đặc Biệt','Combo Đôi'])[(sub.n % 5) + 1],
  image_url = CASE (sub.n % 10) + 1
      WHEN 1 THEN 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=400'
      WHEN 2 THEN 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400'
      WHEN 3 THEN 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=400'
      WHEN 4 THEN 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?w=400'
      WHEN 5 THEN 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=400'
      WHEN 6 THEN 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=400'
      WHEN 7 THEN 'https://images.unsplash.com/photo-1558857563-b371033873b8?w=400'
      WHEN 8 THEN 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400'
      WHEN 9 THEN 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400'
      ELSE 'https://images.unsplash.com/photo-1512149177596-f817c7ef5d4c?w=400'
  END,
  description = 'Món ăn vặt yêu thích khi xem phim, thơm ngon và tiện lợi.'
FROM (
  SELECT 
    id, 
    substring(id::text from 25)::int AS n
  FROM snacks
) sub
WHERE s.id = sub.id;

-- 6. Bảng Users (Chuẩn hóa tên Quản Trị Viên và các tài khoản khách hàng mẫu)
UPDATE users 
SET full_name = 'Quản Trị Viên' 
WHERE email = 'admin@example.com';

UPDATE users u
SET full_name = (ARRAY['Nguyễn','Trần','Lê','Phạm','Hoàng'])[(sub.n % 5) + 1] || ' Văn Khách ' || sub.n
FROM (
  SELECT id, substring(id::text from 25)::int AS n
  FROM users
  WHERE email LIKE 'khachhang%@example.com'
) sub
WHERE u.id = sub.id;

-- ============================================================
-- PHẦN 2: TÁI TẠO SUẤT CHIẾU PHỦ TOÀN BỘ THÁNG 12 (01/12 - 31/12)
-- ============================================================

-- 1. Xóa các suất chiếu cũ chưa có vé đặt
DELETE FROM showtimes 
WHERE id NOT IN (
    SELECT DISTINCT ss.showtime_id 
    FROM showtimeseats ss 
    JOIN tickets t ON t.showtime_seat_id = ss.id
);

-- 2. Bảng tạm phòng chiếu kèm số thứ tự rạp và số thứ tự phòng (1 hoặc 2)
CREATE TEMP TABLE temp_audis AS
SELECT 
    a.id AS auditorium_id,
    c.id AS cinema_id,
    dense_rank() OVER (ORDER BY c.id)::int AS cinema_no,
    CASE WHEN a.name = 'Phòng 1' THEN 1 ELSE 2 END AS room_no,
    a.hall_type
FROM auditoriums a
JOIN cinemas c ON a.cinema_id = c.id
WHERE a.deleted_at IS NULL AND c.deleted_at IS NULL;

-- 3. Bảng tạm khung giờ chiếu đa dạng, tự nhiên theo từng phòng
-- Phòng 1: 08:30, 11:15, 14:00, 16:45, 19:30, 22:15 (cách 165 phút > max thời lượng 144p)
-- Phòng 2: 09:15, 12:00, 14:45, 17:30, 20:15, 23:00 (cách 165 phút)
CREATE TEMP TABLE temp_room_slots AS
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

-- 4. Bảng tạm chứa danh sách phim hiện có
CREATE TEMP TABLE temp_movies AS
SELECT 
    id AS movie_id, 
    COALESCE(duration_min, 100) AS duration_min,
    row_number() OVER (ORDER BY id) AS movie_no
FROM movies
WHERE deleted_at IS NULL;

-- 4b. Bảng tạm phân bổ phim hoạt động cho từng ngày trong tháng 12 (01/12 đến 31/12 = 31 ngày)
CREATE TEMP TABLE temp_day_movies AS
SELECT 
    d.day_offset,
    row_number() OVER (PARTITION BY d.day_offset ORDER BY sub.ptype, sub.movie_no) AS rn,
    sub.movie_no
FROM generate_series(0, 30) d(day_offset)
CROSS JOIN LATERAL (
    -- 4 Phim bom tấn trụ rạp suốt tháng trong khung giờ vàng
    SELECT 1 AS ptype, m AS movie_no FROM generate_series(1, 4) m
    UNION ALL
    -- 16 Phim luân phiên trượt theo ngày (mỗi ngày thêm 3 phim mới, phim cũ hạ rạp)
    SELECT 2 AS ptype, (((d.day_offset * 3 + i) % 92) + 5) AS movie_no FROM generate_series(0, 15) i
    UNION ALL
    -- 4 Phim Sneak-preview chỉ chiếu vào cuối tuần (Thứ 6, Thứ 7, Chủ Nhật)
    SELECT 3 AS ptype, 97 + ((d.day_offset + k) % 4) AS movie_no FROM generate_series(0, 3) k
    WHERE EXTRACT(DOW FROM make_date(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int, 12, 1) + d.day_offset) IN (0, 5, 6)
) sub;

CREATE TEMP TABLE temp_day_counts AS
SELECT day_offset, COUNT(*) AS total_movies_in_day
FROM temp_day_movies
GROUP BY day_offset;

-- 5. Sinh 37,200 suất chiếu: 31 ngày tháng 12 x 200 phòng x 6 ca = 1,200 suất/ngày
CREATE TEMP TABLE temp_new_showtimes AS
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
JOIN temp_day_counts dc ON dc.day_offset = d.day_offset
CROSS JOIN temp_audis a
JOIN temp_room_slots s ON a.room_no = s.room_no
JOIN temp_day_movies dm ON dm.day_offset = d.day_offset 
     AND dm.rn = (((a.cinema_no * 3 + a.room_no * 5 + s.slot_no * 7) % dc.total_movies_in_day) + 1)
JOIN temp_movies m ON m.movie_no = dm.movie_no;

-- 6. Insert vào bảng Showtimes (bỏ qua nếu trùng khung giờ với suất chiếu đã có vé)
INSERT INTO showtimes (id, movie_id, auditorium_id, start_time, end_time, base_price, status)
SELECT t.id, t.movie_id, t.auditorium_id, t.start_time, t.end_time, t.base_price, t.status
FROM temp_new_showtimes t
WHERE NOT EXISTS (
    SELECT 1 FROM showtimes ex 
    WHERE ex.auditorium_id = t.auditorium_id 
    AND tstzrange(ex.start_time, ex.end_time) && tstzrange(t.start_time, t.end_time)
);

-- 7. Sinh toàn bộ ghế cho các suất chiếu mới tạo
-- Các suất chiếu hôm nay và ngày mai đặt trước một số ghế VIP trung tâm để tạo tính chân thực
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
FROM temp_new_showtimes t
JOIN seats se ON se.auditorium_id = t.auditorium_id
WHERE EXISTS (SELECT 1 FROM showtimes st WHERE st.id = t.id);

-- ============================================================
-- PHẦN 3 (v2): NÂNG CẤP SCHEMA LÊN 25 BẢNG (cities, snack_categories, user_favorites)
-- ============================================================

-- 3.1. Bảng cities (tách chuẩn hóa 3NF từ cinemas.city, giữ nguyên cột city để tương thích ngược)
CREATE TABLE IF NOT EXISTS cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO cities (id, name)
SELECT gen_random_uuid(), TRIM(c.city)
FROM cinemas c
WHERE c.city IS NOT NULL AND TRIM(c.city) <> ''
GROUP BY TRIM(c.city)
ON CONFLICT (name) DO NOTHING;

UPDATE cities SET code = 'HCM' WHERE name = 'Hồ Chí Minh' AND code IS NULL;
UPDATE cities SET code = 'HN'  WHERE name = 'Hà Nội'      AND code IS NULL;
UPDATE cities SET code = 'DN'  WHERE name = 'Đà Nẵng'     AND code IS NULL;
UPDATE cities SET code = 'HP'  WHERE name = 'Hải Phòng'   AND code IS NULL;
UPDATE cities SET code = 'CT'  WHERE name = 'Cần Thơ'     AND code IS NULL;

ALTER TABLE cinemas
ADD COLUMN IF NOT EXISTS city_id UUID NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_cinemas_city_id') THEN
        ALTER TABLE cinemas
        ADD CONSTRAINT fk_cinemas_city_id
        FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cinemas_city_id ON cinemas(city_id);

UPDATE cinemas c
SET city_id = ct.id
FROM cities ct
WHERE c.city IS NOT NULL
  AND LOWER(TRIM(c.city)) = LOWER(TRIM(ct.name))
  AND (c.city_id IS NULL OR c.city_id <> ct.id);

-- 3.2. Bảng snack_categories (tách danh mục bắp nước cho snacks)
CREATE TABLE IF NOT EXISTS snack_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT NULL,
    display_order INT NOT NULL DEFAULT 0,
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_snack_categories_deleted_at ON snack_categories(deleted_at);

INSERT INTO snack_categories (id, name, description, display_order)
VALUES
    ('00000010-0000-0000-0000-000000000001'::uuid, 'Combo',      'Combo tiết kiệm gồm bắp và nước',       1),
    ('00000010-0000-0000-0000-000000000002'::uuid, 'Bắp rang',   'Các loại bắp rang bơ, caramel, phô mai', 2),
    ('00000010-0000-0000-0000-000000000003'::uuid, 'Nước uống',  'Nước ngọt có gas, trà sữa, nước suối',   3),
    ('00000010-0000-0000-0000-000000000004'::uuid, 'Đồ ăn nhẹ',  'Snack, hot dog, nachos, kẹo, bánh mì',   4)
ON CONFLICT (name) DO NOTHING;

ALTER TABLE snacks
ADD COLUMN IF NOT EXISTS category_id UUID NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_snacks_category_id') THEN
        ALTER TABLE snacks
        ADD CONSTRAINT fk_snacks_category_id
        FOREIGN KEY (category_id) REFERENCES snack_categories(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_snacks_category_id ON snacks(category_id);

UPDATE snacks s
SET category_id = CASE
    WHEN s.name ILIKE '%combo%' THEN (SELECT id FROM snack_categories WHERE name = 'Combo' LIMIT 1)
    WHEN s.name ILIKE '%bắp%' OR s.name ILIKE '%pop%corn%' THEN (SELECT id FROM snack_categories WHERE name = 'Bắp rang' LIMIT 1)
    WHEN s.name ILIKE '%nước%' OR s.name ILIKE '%trà%' OR s.name ILIKE '%coca%' OR s.name ILIKE '%pepsi%' THEN (SELECT id FROM snack_categories WHERE name = 'Nước uống' LIMIT 1)
    ELSE (SELECT id FROM snack_categories WHERE name = 'Đồ ăn nhẹ' LIMIT 1)
END
WHERE s.category_id IS NULL;

-- 3.3. Bảng user_favorites (lưu phim yêu thích của người dùng)
CREATE TABLE IF NOT EXISTS user_favorites (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_id UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_user_favorites_movie_id ON user_favorites(movie_id);

INSERT INTO user_favorites (user_id, movie_id, created_at)
SELECT u.id, m.id, now()
FROM (
    SELECT id FROM users WHERE email LIKE 'khachhang%@example.com' ORDER BY email LIMIT 10
) u
CROSS JOIN (
    SELECT id FROM movies WHERE deleted_at IS NULL ORDER BY rating_score DESC NULLS LAST, id LIMIT 3
) m
ON CONFLICT (user_id, movie_id) DO NOTHING;

COMMIT;
