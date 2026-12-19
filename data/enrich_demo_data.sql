-- ============================================================
-- SCRIPT LÀM GIÀU DỮ LIỆU DEMO CHO CINEMA_DB (PostgreSQL 16)
-- ============================================================
-- Mục đích: Bổ sung dữ liệu thực tế cho đầy đủ các màn hình demo
--           (/admin/dashboard, /admin/orders, /admin/users,
--            /admin/showtimes, /admin/snacks, /booking, /my-booking, /favorites)
-- Nguyên tắc:
--   - Giữ nguyên 25 bảng hiện có, không thay đổi schema.
--   - 100% Idempotent: chạy nhiều lần không lỗi, không trùng dữ liệu,
--     không xóa dữ liệu hiện có của thành viên khác.
--
-- HƯỚNG DẪN IMPORT (chạy từ thư mục d:\cinema\cinema2):
--   docker cp data/enrich_demo_data.sql cinema-postgres:/tmp/enrich_demo_data.sql
--   docker exec -i cinema-postgres psql -U postgres -d cinema_db -f /tmp/enrich_demo_data.sql
--   docker exec -i cinema-postgres rm /tmp/enrich_demo_data.sql
--   docker exec -i cinema-redis redis-cli FLUSHDB
--
-- CÂU LỆNH SELECT KIỂM TRA NHANH SAU KHI IMPORT:
--   SELECT status, COUNT(*) AS so_don, COALESCE(SUM(total_amount), 0) AS tong_tien
--   FROM bookings WHERE booking_code LIKE 'BK-DEMO-%' GROUP BY status ORDER BY status;
--
--   SELECT r.name AS role, COUNT(*) FILTER (WHERE u.deleted_at IS NULL) AS hoat_dong,
--          COUNT(*) FILTER (WHERE u.deleted_at IS NOT NULL) AS bi_khoa
--   FROM users u JOIN userroles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
--   GROUP BY r.name ORDER BY r.name;
--
--   SELECT COUNT(*) AS tong_user_favorites FROM user_favorites;
--   SELECT status, COUNT(*) FROM showtimeseats GROUP BY status ORDER BY status;
--   SELECT COUNT(DISTINCT cinema_id) AS so_rap_co_mon_ngung_ban
--   FROM cinemasnacks WHERE deleted_at IS NULL AND is_available = false;
-- ============================================================

BEGIN;

SET client_encoding = 'UTF8';

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- NHÓM 2: TÀI KHOẢN DEMO CHUẨN & TRẠNG THÁI NGƯỜI DÙNG
-- (Chạy trước Nhóm 1 & Nhóm 3 để đảm bảo đủ user làm dữ liệu tham chiếu)
-- ============================================================

-- Đảm bảo 3 vai trò chuẩn tồn tại
INSERT INTO roles (name)
VALUES ('Customer'), ('Staff'), ('Admin')
ON CONFLICT (name) DO NOTHING;

-- 2.1. Đảm bảo tài khoản khách hàng demo chính khachhang1@example.com tồn tại
INSERT INTO users (full_name, email, phone, password_hash, auth_provider, avatar_url)
SELECT
    'Nguyễn Văn Khách 1',
    'khachhang1@example.com',
    '0910000001',
    crypt('123456', gen_salt('bf')),
    'local',
    'https://i.pravatar.cc/300?img=22'
WHERE NOT EXISTS (
    SELECT 1 FROM users WHERE LOWER(email) = 'khachhang1@example.com'
);

INSERT INTO userroles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'Customer'
WHERE LOWER(u.email) = 'khachhang1@example.com'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 2.2. Tạo 2 tài khoản Staff hoạt động (mật khẩu: 123456)
INSERT INTO users (full_name, email, phone, password_hash, auth_provider, avatar_url)
SELECT v.full_name, v.email, v.phone, crypt('123456', gen_salt('bf')), 'local', v.avatar_url
FROM (VALUES
    ('Trần Minh Quân', 'staff.demo1@cinema.vn', '0912000101', 'https://i.pravatar.cc/300?img=14'),
    ('Lê Thu Thảo',    'staff.demo2@cinema.vn', '0912000102', 'https://i.pravatar.cc/300?img=45')
) AS v(full_name, email, phone, avatar_url)
WHERE NOT EXISTS (
    SELECT 1 FROM users u WHERE LOWER(u.email) = LOWER(v.email)
);

INSERT INTO userroles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'Staff'
WHERE LOWER(u.email) IN ('staff.demo1@cinema.vn', 'staff.demo2@cinema.vn')
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 2.3. Tạo 2 tài khoản Customer bị khóa mềm (deleted_at = now() - 3 days, mật khẩu: 123456)
INSERT INTO users (full_name, email, phone, password_hash, auth_provider, avatar_url, created_at, updated_at, deleted_at)
SELECT
    v.full_name,
    v.email,
    v.phone,
    crypt('123456', gen_salt('bf')),
    'local',
    v.avatar_url,
    now() - interval '20 days',
    now() - interval '3 days',
    now() - interval '3 days'
FROM (VALUES
    ('Phạm Quốc Khánh', 'locked.demo1@cinema.vn', '0912000201', 'https://i.pravatar.cc/300?img=52'),
    ('Hoàng Ngọc Ánh',  'locked.demo2@cinema.vn', '0912000202', 'https://i.pravatar.cc/300?img=48')
) AS v(full_name, email, phone, avatar_url)
WHERE NOT EXISTS (
    SELECT 1 FROM users u WHERE LOWER(u.email) = LOWER(v.email)
);

INSERT INTO userroles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.name = 'Customer'
WHERE LOWER(u.email) IN ('locked.demo1@cinema.vn', 'locked.demo2@cinema.vn')
ON CONFLICT (user_id, role_id) DO NOTHING;

-- ============================================================
-- NHÓM 5: THỰC ĐƠN BẮP NƯỚC ĐỦ 4 DANH MỤC TẠI 20 RẠP ĐẦU TIÊN
-- (Chạy trước Nhóm 1 để đảm bảo rạp có sẵn cinemasnacks cho bookingsnacks)
-- ============================================================

-- 5.1. Đảm bảo 4 danh mục bắp nước chuẩn tồn tại
INSERT INTO snack_categories (id, name, description, display_order)
VALUES
    ('00000010-0000-0000-0000-000000000001'::uuid, 'Combo',      'Combo tiết kiệm gồm bắp và nước',       1),
    ('00000010-0000-0000-0000-000000000002'::uuid, 'Bắp rang',   'Các loại bắp rang bơ, caramel, phô mai', 2),
    ('00000010-0000-0000-0000-000000000003'::uuid, 'Nước uống',  'Nước ngọt có gas, trà sữa, nước suối',   3),
    ('00000010-0000-0000-0000-000000000004'::uuid, 'Đồ ăn nhẹ',  'Snack, hot dog, nachos, kẹo, bánh mì',   4)
ON CONFLICT (name) DO NOTHING;

-- 5.2. Gán category_id cho các món snacks chưa được phân loại
UPDATE snacks s
SET category_id = CASE
    WHEN s.name ILIKE '%combo%' THEN (SELECT id FROM snack_categories WHERE name = 'Combo' LIMIT 1)
    WHEN s.name ILIKE '%bắp%' OR s.name ILIKE '%pop%corn%' THEN (SELECT id FROM snack_categories WHERE name = 'Bắp rang' LIMIT 1)
    WHEN s.name ILIKE '%nước%' OR s.name ILIKE '%trà%' OR s.name ILIKE '%coca%' OR s.name ILIKE '%pepsi%' THEN (SELECT id FROM snack_categories WHERE name = 'Nước uống' LIMIT 1)
    ELSE (SELECT id FROM snack_categories WHERE name = 'Đồ ăn nhẹ' LIMIT 1)
END
WHERE s.category_id IS NULL
  AND s.deleted_at IS NULL;

-- 5.3. Bổ sung thực đơn cho 20 rạp hoạt động đầu tiên (ưu tiên HCM, Hà Nội, Đà Nẵng)
--      Đảm bảo mỗi rạp có ít nhất 2 món cho mỗi danh mục trong 4 danh mục chuẩn
WITH top_cinemas AS (
    SELECT
        c.id AS cinema_id,
        ROW_NUMBER() OVER (
            ORDER BY
                CASE
                    WHEN c.city ILIKE '%Hồ Chí Minh%' THEN 1
                    WHEN c.city ILIKE '%Hà Nội%'      THEN 2
                    WHEN c.city ILIKE '%Đà Nẵng%'     THEN 3
                    ELSE 4
                END,
                c.id
        ) AS cinema_rank
    FROM cinemas c
    WHERE c.deleted_at IS NULL
),
target_cinemas AS (
    SELECT cinema_id
    FROM top_cinemas
    WHERE cinema_rank <= 20
),
ranked_snacks AS (
    SELECT
        s.id AS snack_id,
        sc.name AS category_name,
        ROW_NUMBER() OVER (PARTITION BY sc.id ORDER BY s.id) AS snack_rank
    FROM snacks s
    JOIN snack_categories sc ON sc.id = s.category_id
    WHERE s.deleted_at IS NULL
      AND sc.deleted_at IS NULL
      AND sc.name IN ('Combo', 'Bắp rang', 'Nước uống', 'Đồ ăn nhẹ')
),
pick_snacks AS (
    SELECT
        snack_id,
        CASE category_name
            WHEN 'Combo'     THEN CASE WHEN snack_rank = 1 THEN 89000 ELSE 109000 END
            WHEN 'Bắp rang'  THEN CASE WHEN snack_rank = 1 THEN 45000 ELSE 55000  END
            WHEN 'Nước uống' THEN CASE WHEN snack_rank = 1 THEN 30000 ELSE 39000  END
            ELSE                  CASE WHEN snack_rank = 1 THEN 40000 ELSE 49000  END
        END::numeric(10,2) AS default_price
    FROM ranked_snacks
    WHERE snack_rank <= 2
)
INSERT INTO cinemasnacks (cinema_id, snack_id, price, is_available)
SELECT
    tc.cinema_id,
    ps.snack_id,
    ps.default_price,
    true
FROM target_cinemas tc
CROSS JOIN pick_snacks ps
ON CONFLICT (cinema_id, snack_id) DO NOTHING;

-- 5.4. Đặt 1 món is_available = false cho mỗi rạp trong 20 rạp đầu tiên (chỉ đặt nếu rạp chưa có món nào tạm ngừng bán)
WITH top_cinemas AS (
    SELECT
        c.id AS cinema_id,
        ROW_NUMBER() OVER (
            ORDER BY
                CASE
                    WHEN c.city ILIKE '%Hồ Chí Minh%' THEN 1
                    WHEN c.city ILIKE '%Hà Nội%'      THEN 2
                    WHEN c.city ILIKE '%Đà Nẵng%'     THEN 3
                    ELSE 4
                END,
                c.id
        ) AS cinema_rank
    FROM cinemas c
    WHERE c.deleted_at IS NULL
),
cinemas_need_disabled AS (
    SELECT tc.cinema_id
    FROM top_cinemas tc
    WHERE tc.cinema_rank <= 20
      AND NOT EXISTS (
          SELECT 1
          FROM cinemasnacks cs
          WHERE cs.cinema_id = tc.cinema_id
            AND cs.deleted_at IS NULL
            AND cs.is_available = false
      )
),
candidate_snack AS (
    SELECT
        cs.id AS cinema_snack_id,
        ROW_NUMBER() OVER (
            PARTITION BY cs.cinema_id
            ORDER BY
                CASE WHEN sc.name = 'Đồ ăn nhẹ' THEN 1 ELSE 2 END,
                cs.id DESC
        ) AS rn
    FROM cinemasnacks cs
    JOIN cinemas_need_disabled cnd ON cnd.cinema_id = cs.cinema_id
    JOIN snacks s ON s.id = cs.snack_id AND s.deleted_at IS NULL
    LEFT JOIN snack_categories sc ON sc.id = s.category_id
    WHERE cs.deleted_at IS NULL
      AND cs.is_available = true
)
UPDATE cinemasnacks cs
SET is_available = false
FROM candidate_snack cand
WHERE cs.id = cand.cinema_snack_id
  AND cand.rn = 1;

-- ============================================================
-- NHÓM 1: 65 ĐƠN ĐẶT VÉ MẪU BK-DEMO-001 .. BK-DEMO-065
--   - 001..050: success (kèm tickets + qr_code + payments success + ~50% có bookingsnacks)
--               trải đều 30 ngày gần nhất, tập trung dày hơn ở 14 ngày gần nhất
--   - 051..055: pending còn hạn (expires_at = now() + 30 minutes)
--   - 056..060: pending đã quá hạn (expires_at = now() - 2 hours)
--   - 061..065: cancelled (kèm payments failed)
--   - Cập nhật showtimeseats.status = 'reserved' cho ghế thuộc đơn active (success & pending còn hạn)
-- ============================================================

DO $$
DECLARE
    v_primary_user_id   UUID;
    v_customer_ids      UUID[];
    v_customer_count    INT;
    v_top_movie_ids     UUID[];
    v_top_movie_count   INT;

    v_i                 INT;
    v_booking_code      VARCHAR(20);
    v_booking_id        UUID;
    v_user_id           UUID;
    v_status            VARCHAR(20);
    v_created_at        TIMESTAMPTZ;
    v_updated_at        TIMESTAMPTZ;
    v_expires_at        TIMESTAMPTZ;
    v_day_ago           INT;

    v_movie_idx         INT;
    v_target_movie_id   UUID;
    v_seat_count        INT;

    v_showtime_id       UUID;
    v_cinema_id         UUID;
    v_base_price        NUMERIC(10,2);

    v_seat_rec          RECORD;
    v_snack_rec         RECORD;
    v_ticket_price      NUMERIC(10,2);
    v_tickets_total     NUMERIC(12,2);
    v_snacks_total      NUMERIC(12,2);
    v_total_amount      NUMERIC(12,2);
    v_inserted_tickets  INT;

    v_provider          VARCHAR(30);
    v_method            VARCHAR(30);
    v_providers         TEXT[] := ARRAY['VNPAY', 'MOMO', 'ZALOPAY'];
    v_methods           TEXT[] := ARRAY['QR', 'ATM', 'CC'];
BEGIN
    -- Lấy tài khoản khách hàng demo chính
    SELECT id INTO v_primary_user_id
    FROM users
    WHERE LOWER(email) = 'khachhang1@example.com'
      AND deleted_at IS NULL
    LIMIT 1;

    -- Lấy danh sách tài khoản Customer đang hoạt động
    SELECT ARRAY_AGG(u.id ORDER BY u.email)
    INTO v_customer_ids
    FROM users u
    JOIN userroles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id AND r.name = 'Customer'
    WHERE u.deleted_at IS NULL;

    v_customer_count := COALESCE(array_length(v_customer_ids, 1), 0);
    IF v_customer_count = 0 THEN
        RAISE NOTICE 'Không tìm thấy tài khoản Customer hoạt động, bỏ qua Nhóm 1.';
        RETURN;
    END IF;

    IF v_primary_user_id IS NULL THEN
        v_primary_user_id := v_customer_ids[1];
    END IF;

    -- Lấy Top 8 phim nổi bật có suất chiếu khả dụng để phân bổ doanh thu đẹp cho Dashboard
    SELECT ARRAY_AGG(m_sub.id ORDER BY m_sub.rn)
    INTO v_top_movie_ids
    FROM (
        SELECT
            m.id,
            ROW_NUMBER() OVER (
                ORDER BY
                    CASE WHEN m.status = 'now_showing' THEN 1 ELSE 2 END,
                    m.rating_score DESC NULLS LAST,
                    m.id
            ) AS rn
        FROM movies m
        WHERE m.deleted_at IS NULL
          AND EXISTS (
              SELECT 1
              FROM showtimes st
              WHERE st.movie_id = m.id
                AND st.status <> 'cancelled'
          )
        LIMIT 8
    ) m_sub;

    v_top_movie_count := COALESCE(array_length(v_top_movie_ids, 1), 0);
    IF v_top_movie_count = 0 THEN
        RAISE NOTICE 'Không tìm thấy phim có suất chiếu, bỏ qua Nhóm 1.';
        RETURN;
    END IF;

    FOR v_i IN 1..65 LOOP
        v_booking_code := 'BK-DEMO-' || lpad(v_i::text, 3, '0');

        -- Idempotent: bỏ qua nếu đơn đã tồn tại
        IF EXISTS (SELECT 1 FROM bookings WHERE booking_code = v_booking_code) THEN
            CONTINUE;
        END IF;

        -- 1. Xác định trạng thái, thời gian và khách hàng
        IF v_i <= 50 THEN
            v_status := 'success';

            -- 35 đơn đầu (70%) trải dày trong 14 ngày gần nhất (day_ago 0..13)
            -- 15 đơn sau (30%) trải đều từ ngày 14..28 trước đó
            IF v_i <= 35 THEN
                v_day_ago := (v_i - 1) % 14;
            ELSE
                v_day_ago := 14 + (v_i - 36);
            END IF;

            IF v_day_ago = 0 THEN
                v_created_at := now() - (((v_i % 5) + 1) * interval '1 hour') - (((v_i * 7) % 45) * interval '1 minute');
            ELSE
                v_created_at := date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'
                                - (v_day_ago * interval '1 day')
                                + ((9 + ((v_i * 3) % 12)) * interval '1 hour')
                                + (((v_i * 13) % 60) * interval '1 minute');
            END IF;

            v_updated_at := v_created_at + interval '2 minutes';
            v_expires_at := v_created_at + interval '15 minutes';

            -- Đảm bảo khachhang1@example.com có nhiều đơn success kèm QR
            IF v_i IN (1, 2, 3, 4, 5, 15, 25, 36) THEN
                v_user_id := v_primary_user_id;
            ELSE
                v_user_id := v_customer_ids[((v_i - 1) % v_customer_count) + 1];
            END IF;

            v_seat_count := CASE WHEN v_i % 3 = 0 THEN 3 ELSE 2 END;

        ELSIF v_i <= 55 THEN
            -- 5 đơn pending còn hạn (+30 phút) để demo Hủy đơn / Thanh toán lại
            v_status     := 'pending';
            v_created_at := now() - ((v_i - 50) * interval '3 minutes');
            v_updated_at := v_created_at;
            v_expires_at := now() + interval '30 minutes';

            IF v_i IN (51, 52, 53) THEN
                v_user_id := v_primary_user_id;
            ELSE
                v_user_id := v_customer_ids[((v_i - 51) % v_customer_count) + 1];
            END IF;

            v_seat_count := 2;

        ELSIF v_i <= 60 THEN
            -- 5 đơn pending đã quá hạn (-2 giờ) để hiển thị nhãn "Hết hạn" trên /admin/orders
            v_status     := 'pending';
            v_created_at := now() - interval '2 hours 15 minutes' - ((v_i - 56) * interval '10 minutes');
            v_updated_at := v_created_at;
            v_expires_at := now() - interval '2 hours';

            IF v_i = 56 THEN
                v_user_id := v_primary_user_id;
            ELSE
                v_user_id := v_customer_ids[((v_i - 55) % v_customer_count) + 1];
            END IF;

            v_seat_count := 2;

        ELSE
            -- 5 đơn cancelled kèm payments failed
            v_status     := 'cancelled';
            v_created_at := now() - ((v_i - 60) * interval '2 days') - interval '2 hours';
            v_updated_at := v_created_at + interval '10 minutes';
            v_expires_at := v_created_at + interval '15 minutes';

            IF v_i = 61 THEN
                v_user_id := v_primary_user_id;
            ELSE
                v_user_id := v_customer_ids[((v_i - 60) % v_customer_count) + 1];
            END IF;

            v_seat_count := 2;
        END IF;

        -- 2. Phân bổ trọng số cho Top 8 phim để biểu đồ Top phim rõ thứ bậc
        v_movie_idx := CASE
            WHEN v_i <= 12 THEN 1
            WHEN v_i <= 22 THEN 2
            WHEN v_i <= 30 THEN 3
            WHEN v_i <= 36 THEN 4
            WHEN v_i <= 41 THEN 5
            WHEN v_i <= 45 THEN 6
            WHEN v_i <= 48 THEN 7
            WHEN v_i <= 50 THEN 8
            ELSE ((v_i - 1) % v_top_movie_count) + 1
        END;
        IF v_movie_idx > v_top_movie_count THEN
            v_movie_idx := ((v_movie_idx - 1) % v_top_movie_count) + 1;
        END IF;
        v_target_movie_id := v_top_movie_ids[v_movie_idx];

        -- 3. Tìm suất chiếu của phim mục tiêu còn đủ ghế trống chưa gắn vé
        --    (tránh Suất chiếu #1 00000008-...0001 để giữ sạch cho test hold ghế)
        v_showtime_id := NULL;
        v_cinema_id   := NULL;
        v_base_price  := NULL;

        SELECT st.id, a.cinema_id, st.base_price
        INTO v_showtime_id, v_cinema_id, v_base_price
        FROM showtimes st
        JOIN auditoriums a ON a.id = st.auditorium_id
        WHERE st.movie_id = v_target_movie_id
          AND st.status <> 'cancelled'
          AND st.id <> '00000008-0000-0000-0000-000000000001'::uuid
          AND (
              SELECT COUNT(*)
              FROM showtimeseats ss
              WHERE ss.showtime_id = st.id
                AND ss.status = 'available'
                AND NOT EXISTS (
                    SELECT 1 FROM tickets t WHERE t.showtime_seat_id = ss.id
                )
          ) >= v_seat_count
        ORDER BY ABS(EXTRACT(EPOCH FROM (st.start_time - now()))), st.id
        LIMIT 1;

        -- Fallback: nếu phim mục tiêu hết ghế trống, lấy suất chiếu bất kỳ còn đủ ghế trống
        IF v_showtime_id IS NULL THEN
            SELECT st.id, a.cinema_id, st.base_price
            INTO v_showtime_id, v_cinema_id, v_base_price
            FROM showtimes st
            JOIN auditoriums a ON a.id = st.auditorium_id
            WHERE st.status <> 'cancelled'
              AND st.id <> '00000008-0000-0000-0000-000000000001'::uuid
              AND (
                  SELECT COUNT(*)
                  FROM showtimeseats ss
                  WHERE ss.showtime_id = st.id
                    AND ss.status = 'available'
                    AND NOT EXISTS (
                        SELECT 1 FROM tickets t WHERE t.showtime_seat_id = ss.id
                    )
              ) >= v_seat_count
            ORDER BY ABS(EXTRACT(EPOCH FROM (st.start_time - now()))), st.id
            LIMIT 1;
        END IF;

        IF v_showtime_id IS NULL THEN
            RAISE NOTICE 'Không còn suất chiếu đủ % ghế trống cho %, bỏ qua.', v_seat_count, v_booking_code;
            CONTINUE;
        END IF;

        -- 4. Tạo bản ghi bookings
        INSERT INTO bookings (user_id, booking_code, total_amount, status, created_at, updated_at, expires_at)
        VALUES (v_user_id, v_booking_code, 0, v_status, v_created_at, v_updated_at, v_expires_at)
        RETURNING id INTO v_booking_id;

        -- 5. Tạo tickets cho các ghế trống đã chọn
        v_tickets_total    := 0;
        v_inserted_tickets := 0;

        FOR v_seat_rec IN
            SELECT
                ss.id AS showtime_seat_id,
                se.seat_code,
                COALESCE(sty.extra_price, 0) AS extra_price
            FROM showtimeseats ss
            JOIN seats se ON se.id = ss.seat_id
            JOIN seattypes sty ON sty.id = se.seat_type_id
            WHERE ss.showtime_id = v_showtime_id
              AND ss.status = 'available'
              AND NOT EXISTS (
                  SELECT 1 FROM tickets t WHERE t.showtime_seat_id = ss.id
              )
            ORDER BY se.row_label, se.column_number
            LIMIT v_seat_count
        LOOP
            v_ticket_price := v_base_price + v_seat_rec.extra_price;

            INSERT INTO tickets (booking_id, showtime_seat_id, price, qr_code, created_at)
            VALUES (
                v_booking_id,
                v_seat_rec.showtime_seat_id,
                v_ticket_price,
                CASE WHEN v_status = 'success' THEN 'QR-' || v_booking_code || '-' || v_seat_rec.seat_code ELSE NULL END,
                v_created_at
            );

            -- Cập nhật ghế sang 'reserved' cho đơn active (success hoặc pending còn hạn)
            IF v_status = 'success' OR (v_status = 'pending' AND v_expires_at > now()) THEN
                UPDATE showtimeseats
                SET status = 'reserved'
                WHERE id = v_seat_rec.showtime_seat_id;
            END IF;

            v_tickets_total    := v_tickets_total + v_ticket_price;
            v_inserted_tickets := v_inserted_tickets + 1;
        END LOOP;

        -- Phòng ngừa: nếu không chèn được vé nào thì xóa booking vừa tạo và bỏ qua
        IF v_inserted_tickets = 0 THEN
            DELETE FROM bookings WHERE id = v_booking_id;
            CONTINUE;
        END IF;

        -- 6. Thêm bắp nước (bookingsnacks) cho ~50% đơn success (các số lẻ 1..49) và 2 đơn pending còn hạn (51, 52)
        v_snacks_total := 0;

        IF (v_i <= 50 AND v_i % 2 = 1) OR v_i IN (51, 52) THEN
            FOR v_snack_rec IN
                SELECT cs.id AS cinema_snack_id, cs.price
                FROM cinemasnacks cs
                WHERE cs.cinema_id = v_cinema_id
                  AND cs.deleted_at IS NULL
                  AND cs.is_available = true
                ORDER BY cs.id
                LIMIT (CASE WHEN v_i % 4 = 1 THEN 2 ELSE 1 END)
            LOOP
                INSERT INTO bookingsnacks (booking_id, cinema_snack_id, quantity, unit_price)
                VALUES (
                    v_booking_id,
                    v_snack_rec.cinema_snack_id,
                    CASE WHEN v_i % 6 = 1 THEN 2 ELSE 1 END,
                    v_snack_rec.price
                );

                v_snacks_total := v_snacks_total + (v_snack_rec.price * (CASE WHEN v_i % 6 = 1 THEN 2 ELSE 1 END));
            END LOOP;

            -- Fallback nếu rạp của suất chiếu chưa có bắp nước khả dụng
            IF v_snacks_total = 0 THEN
                SELECT cs.id AS cinema_snack_id, cs.price
                INTO v_snack_rec
                FROM cinemasnacks cs
                WHERE cs.deleted_at IS NULL
                  AND cs.is_available = true
                ORDER BY cs.id
                LIMIT 1;

                IF FOUND THEN
                    INSERT INTO bookingsnacks (booking_id, cinema_snack_id, quantity, unit_price)
                    VALUES (v_booking_id, v_snack_rec.cinema_snack_id, 1, v_snack_rec.price);

                    v_snacks_total := v_snack_rec.price;
                END IF;
            END IF;
        END IF;

        -- 7. Cập nhật total_amount chính xác cho booking
        v_total_amount := v_tickets_total + v_snacks_total;

        UPDATE bookings
        SET total_amount = v_total_amount
        WHERE id = v_booking_id;

        -- 8. Tạo bản ghi payments cho đơn success và cancelled
        v_provider := v_providers[((v_i - 1) % 3) + 1];
        v_method   := v_methods[((v_i - 1) % 3) + 1];

        IF v_status = 'success' THEN
            INSERT INTO payments (booking_id, provider, method, amount, status, transaction_ref, metadata, paid_at, created_at)
            VALUES (
                v_booking_id,
                v_provider,
                v_method,
                v_total_amount,
                'success',
                'TXN-' || v_booking_code,
                jsonb_build_object(
                    'source', 'enrich_demo_data',
                    'booking_code', v_booking_code,
                    'provider', v_provider,
                    'method', v_method
                ),
                v_created_at + interval '2 minutes',
                v_created_at + interval '1 minute'
            );
        ELSIF v_status = 'cancelled' THEN
            INSERT INTO payments (booking_id, provider, method, amount, status, transaction_ref, metadata, paid_at, created_at)
            VALUES (
                v_booking_id,
                v_provider,
                'QR',
                v_total_amount,
                'failed',
                'TXN-FAIL-' || v_booking_code,
                jsonb_build_object(
                    'source', 'enrich_demo_data',
                    'booking_code', v_booking_code,
                    'provider', v_provider,
                    'reason', 'USER_CANCELLED_OR_PAYMENT_FAILED'
                ),
                NULL,
                v_created_at + interval '5 minutes'
            );
        END IF;
    END LOOP;
END $$;

-- ============================================================
-- NHÓM 3: PHIM YÊU THÍCH (user_favorites)
--   - Bổ sung ~35-42 bản ghi cho 7 tài khoản khách hàng demo đầu tiên
--   - Mỗi tài khoản (bao gồm khachhang1@example.com) có ít nhất 6 phim
--     thuộc 6 thể loại khác nhau để demo bộ lọc thể loại tại /favorites
-- ============================================================

WITH demo_customers AS (
    SELECT
        u.id AS user_id,
        ROW_NUMBER() OVER (
            ORDER BY
                CASE WHEN LOWER(u.email) = 'khachhang1@example.com' THEN 0 ELSE 1 END,
                u.email
        ) AS user_rn
    FROM users u
    JOIN userroles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id AND r.name = 'Customer'
    WHERE u.deleted_at IS NULL
    LIMIT 7
),
movie_primary_genre AS (
    SELECT
        m.id AS movie_id,
        m.rating_score,
        MIN(g.name) AS primary_genre
    FROM movies m
    JOIN moviegenres mg ON mg.movie_id = m.id
    JOIN genres g ON g.id = mg.genre_id
    WHERE m.deleted_at IS NULL
    GROUP BY m.id, m.rating_score
),
ranked_by_genre AS (
    SELECT
        movie_id,
        primary_genre,
        ROW_NUMBER() OVER (PARTITION BY primary_genre ORDER BY rating_score DESC NULLS LAST, movie_id) AS genre_slot
    FROM movie_primary_genre
),
ordered_diverse_movies AS (
    -- Xen kẽ các thể loại khác nhau (12 thể loại/vòng) nên 6 phim liên tiếp luôn khác thể loại
    SELECT
        movie_id,
        ROW_NUMBER() OVER (ORDER BY genre_slot, primary_genre, movie_id) AS movie_rn
    FROM ranked_by_genre
),
movie_total AS (
    SELECT COUNT(*) AS cnt FROM ordered_diverse_movies
)
INSERT INTO user_favorites (user_id, movie_id, created_at)
SELECT
    dc.user_id,
    odm.movie_id,
    now() - ((dc.user_rn + slot.s) * interval '1 day')
FROM demo_customers dc
CROSS JOIN generate_series(0, 5) AS slot(s)
CROSS JOIN movie_total mt
JOIN ordered_diverse_movies odm
  ON odm.movie_rn = ((((dc.user_rn - 1) * 2 + slot.s) % mt.cnt) + 1)
WHERE mt.cnt > 0
ON CONFLICT (user_id, movie_id) DO NOTHING;

-- ============================================================
-- NHÓM 4: TRẠNG THÁI GHẾ BẢO TRÌ (maintenance) TRÊN SUẤT CHIẾU 2 NGÀY TỚI
--   - Áp dụng cho các rạp chính tại Hồ Chí Minh và Hà Nội
--   - Đánh dấu 2 ghế trống (chưa có vé) sang 'maintenance' trên mỗi suất chiếu
--     (chỉ đánh dấu nếu suất chiếu đó chưa có ghế maintenance nào -> 100% idempotent)
-- ============================================================

WITH target_showtimes AS (
    SELECT st.id AS showtime_id
    FROM showtimes st
    JOIN auditoriums a ON a.id = st.auditorium_id AND a.deleted_at IS NULL
    JOIN cinemas c ON c.id = a.cinema_id AND c.deleted_at IS NULL
    WHERE st.status = 'scheduled'
      AND st.id <> '00000008-0000-0000-0000-000000000001'::uuid
      AND (c.city ILIKE '%Hồ Chí Minh%' OR c.city ILIKE '%Hà Nội%')
      AND st.start_time >= (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND st.start_time <  ((date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '2 days') AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND NOT EXISTS (
          SELECT 1
          FROM showtimeseats ss_m
          WHERE ss_m.showtime_id = st.id
            AND ss_m.status = 'maintenance'
      )
),
candidate_maintenance_seats AS (
    SELECT
        ss.id AS showtime_seat_id,
        ROW_NUMBER() OVER (
            PARTITION BY ss.showtime_id
            ORDER BY
                CASE WHEN se.seat_code IN ('A1', 'A8', 'B1', 'B8') THEN 1 ELSE 2 END,
                se.row_label,
                se.column_number
        ) AS rn
    FROM showtimeseats ss
    JOIN target_showtimes ts ON ts.showtime_id = ss.showtime_id
    JOIN seats se ON se.id = ss.seat_id
    WHERE ss.status = 'available'
      AND NOT EXISTS (
          SELECT 1 FROM tickets t WHERE t.showtime_seat_id = ss.id
      )
)
UPDATE showtimeseats ss
SET status = 'maintenance'
FROM candidate_maintenance_seats cms
WHERE ss.id = cms.showtime_seat_id
  AND cms.rn <= 2;

COMMIT;
