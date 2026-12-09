using Microsoft.Extensions.Logging;
using MovieBooking.Data.Entities;
using MovieBooking.Data.Repositories.Interfaces;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;
using StackExchange.Redis;

namespace MovieBooking.Service.Services;

public sealed class SeatHoldService : ISeatHoldService
{
    private const int Ok = 200;
    private const int BadRequest = 400;
    private const int NotFound = 404;
    private const int Conflict = 409;
    private const int ServiceUnavailable = 503;

    private static readonly TimeSpan HoldDuration = TimeSpan.FromMinutes(5);

    private const string AtomicHoldLuaScript = """
        for i = 1, #KEYS do
            if redis.call('EXISTS', KEYS[i]) == 1 then
                return 0
            end
        end

        for i = 1, #KEYS do
            redis.call('SET', KEYS[i], ARGV[1], 'PX', ARGV[2])
        end

        return 1
        """;

    private readonly IShowtimeRepository _showtimeRepository;
    private readonly IShowtimeSeatRepository _showtimeSeatRepository;
    private readonly IBookingRepository _bookingRepository;
    private readonly IRedisService _redisService;
    private readonly IConnectionMultiplexer _redis;
    private readonly ILogger<SeatHoldService> _logger;

    public SeatHoldService(
        IShowtimeRepository showtimeRepository,
        IShowtimeSeatRepository showtimeSeatRepository,
        IBookingRepository bookingRepository,
        IRedisService redisService,
        IConnectionMultiplexer redis,
        ILogger<SeatHoldService> logger)
    {
        _showtimeRepository = showtimeRepository;
        _showtimeSeatRepository = showtimeSeatRepository;
        _bookingRepository = bookingRepository;
        _redisService = redisService;
        _redis = redis;
        _logger = logger;
    }

    public async Task CleanupExpiredPendingBookingsAsync(Guid showtimeId)
    {
        try
        {
            var now = DateTime.UtcNow;
            var expiredBookings = await _bookingRepository.GetExpiredPendingBookingsForShowtimeAsync(showtimeId, now);
            if (!expiredBookings.Any())
                return;

            foreach (var booking in expiredBookings)
            {
                booking.Status = "cancelled";
                booking.UpdatedAt = now;
                ReleaseBookingSeats(booking, showtimeId);
                _bookingRepository.RemoveTickets(booking.Tickets);
            }

            await _bookingRepository.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "[LazySweep] Lỗi khi dọn dẹp booking hết hạn cho suất chiếu {ShowtimeId}", showtimeId);
        }
    }

    public async Task<SeatHoldActionResult> HoldShowtimeSeatsAsync(Guid showtimeId, Guid userId, List<Guid> seatIds)
    {
        if (seatIds == null || !seatIds.Any())
            return new(BadRequest, new { message = "Danh sách ghế không được để trống." });

        if (!await _showtimeRepository.ExistsAsync(showtimeId))
            return new(NotFound, new { message = $"Không tìm thấy suất chiếu với ID: {showtimeId}" });

        await CleanupExpiredPendingBookingsAsync(showtimeId);
        await CancelUserPendingBookingAsync(userId, showtimeId);

        var requestedSeatIds = seatIds.Distinct().ToList();
        var showtimeSeats = await _showtimeSeatRepository.GetByShowtimeAndSeatOrShowtimeSeatIdsAsync(showtimeId, requestedSeatIds);

        var matchedIds = showtimeSeats.Select(ss => ss.SeatId).Concat(showtimeSeats.Select(ss => ss.Id)).ToHashSet();
        var missingIds = requestedSeatIds.Where(sid => !matchedIds.Contains(sid)).ToList();
        if (missingIds.Any())
            return new(BadRequest, new { message = $"Không tìm thấy ghế trong suất chiếu: {string.Join(", ", missingIds)}" });

        var unavailableSeats = showtimeSeats
            .Where(ss => !string.Equals(ss.Status, "available", StringComparison.OrdinalIgnoreCase))
            .ToList();

        if (unavailableSeats.Any())
        {
            var seatCodes = unavailableSeats.Select(s => s.Seat?.SeatCode ?? s.SeatId.ToString()).ToList();
            return new(Conflict, new
            {
                message = $"Ghế không khả dụng (đã có người đặt): {string.Join(", ", seatCodes)}",
                unavailableSeats = unavailableSeats.Select(s => s.SeatId)
            });
        }

        var (acquired, conflictSeatCode) = await AcquireRedisSeatLocksAsync(showtimeId, userId, showtimeSeats, HoldDuration);
        if (!acquired)
            return new(Conflict, new { message = $"Ghế {conflictSeatCode} đang được người khác giữ." });

        var expiresAt = DateTime.UtcNow.Add(HoldDuration);
        var holdToken = Guid.NewGuid().ToString();
        var holdTokenData = new HoldTokenData
        {
            UserId = userId,
            ShowtimeId = showtimeId,
            SeatIds = showtimeSeats.Select(s => s.SeatId).Distinct().ToList(),
            ShowtimeSeatIds = showtimeSeats.Select(s => s.Id).Distinct().ToList(),
            ExpiresAt = expiresAt
        };

        await _redisService.SetObjectAsync($"hold:token:{holdToken}", holdTokenData, HoldDuration);
        await _redisService.SetObjectAsync($"hold:{holdToken}", holdTokenData, HoldDuration);

        return new(Ok, new HoldSeatsResponse
        {
            HoldToken = holdToken,
            ExpiresAt = expiresAt,
            SeatIds = seatIds
        });
    }

    public async Task<SeatHoldActionResult> ReleaseHoldAsync(string holdToken)
    {
        if (string.IsNullOrWhiteSpace(holdToken))
            return new(BadRequest, new { message = "Hold token không hợp lệ." });

        var holdTokenData = await _redisService.GetObjectAsync<HoldTokenData>($"hold:token:{holdToken}")
                         ?? await _redisService.GetObjectAsync<HoldTokenData>($"hold:{holdToken}");

        if (holdTokenData == null)
            return new(NotFound, new { message = "Hold token không tồn tại hoặc đã hết hạn." });

        foreach (var seatId in holdTokenData.SeatIds)
            await _redisService.RemoveAsync($"hold:{holdTokenData.ShowtimeId}:{seatId}");

        if (holdTokenData.ShowtimeSeatIds != null)
        {
            foreach (var ssId in holdTokenData.ShowtimeSeatIds)
                await _redisService.RemoveAsync($"hold:{holdTokenData.ShowtimeId}:{ssId}");
        }

        await _redisService.RemoveAsync($"hold:token:{holdToken}");
        await _redisService.RemoveAsync($"hold:{holdToken}");

        return new(Ok, new
        {
            message = "Đã giải phóng ghế thành công.",
            holdToken,
            showtimeId = holdTokenData.ShowtimeId,
            seatIds = holdTokenData.SeatIds
        });
    }

    public async Task<SeatHoldActionResult> HoldSeatIdsAtomicAsync(Guid showtimeId, Guid userId, List<Guid> showtimeSeatIds)
    {
        if (showtimeSeatIds == null || showtimeSeatIds.Count == 0)
            return new(BadRequest, new { message = "Vui lòng chọn ít nhất một ghế." });

        var seatIds = showtimeSeatIds.Distinct().ToList();
        if (seatIds.Count != showtimeSeatIds.Count)
            return new(BadRequest, new { message = "Danh sách ghế có ID bị trùng." });

        if (!await _showtimeRepository.ExistsAsync(showtimeId))
            return new(NotFound, new { message = "Không tìm thấy suất chiếu." });

        var availableSeats = await _showtimeSeatRepository.GetAvailableShowtimeSeatIdsAsync(showtimeId, seatIds);
        if (availableSeats.Count != seatIds.Count)
            return new(Conflict, new { message = "Có ghế không thuộc suất chiếu hoặc không còn khả dụng." });

        var holdToken = Guid.NewGuid().ToString("N");
        var keys = seatIds.Select(id => (RedisKey)$"seat-hold:{{{showtimeId}}}:{id}").ToArray();
        var holdValue = $"{userId}|{holdToken}";
        var expiryMilliseconds = (long)HoldDuration.TotalMilliseconds;

        try
        {
            var database = _redis.GetDatabase();
            var result = (int)await database.ScriptEvaluateAsync(
                AtomicHoldLuaScript,
                keys,
                new RedisValue[] { holdValue, expiryMilliseconds });

            if (result != 1)
                return new(Conflict, new { message = "Có ghế đang được người khác giữ. Vui lòng chọn lại." });

            return new(Ok, new
            {
                showtimeId,
                showtimeSeatIds = seatIds,
                holdToken,
                expiresInSeconds = (int)HoldDuration.TotalSeconds
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Không thể giữ ghế cho suất chiếu {ShowtimeId}", showtimeId);
            return new(ServiceUnavailable, new { message = "Dịch vụ giữ ghế tạm thời không khả dụng. Vui lòng thử lại." });
        }
    }

    private async Task CancelUserPendingBookingAsync(Guid userId, Guid showtimeId)
    {
        var existingPending = await _bookingRepository.GetUserPendingBookingForShowtimeAsync(userId, showtimeId);
        if (existingPending == null)
            return;

        existingPending.Status = "cancelled";
        existingPending.UpdatedAt = DateTime.UtcNow;

        foreach (var ticket in existingPending.Tickets)
        {
            if (ticket.ShowtimeSeat != null)
            {
                ticket.ShowtimeSeat.Status = "available";
                await _redisService.RemoveAsync($"hold:{showtimeId}:{ticket.ShowtimeSeat.SeatId}");
            }
        }

        _bookingRepository.RemoveTickets(existingPending.Tickets);
        await _bookingRepository.SaveChangesAsync();
    }

    private static void ReleaseBookingSeats(Booking booking, Guid showtimeId)
    {
        foreach (var ticket in booking.Tickets)
        {
            if (ticket.ShowtimeSeat != null && ticket.ShowtimeSeat.ShowtimeId == showtimeId)
                ticket.ShowtimeSeat.Status = "available";
        }
    }

    private async Task<(bool Acquired, string? ConflictSeatCode)> AcquireRedisSeatLocksAsync(
        Guid showtimeId, Guid userId, List<ShowtimeSeat> showtimeSeats, TimeSpan ttl)
    {
        var acquiredKeys = new List<string>();
        var userIdText = userId.ToString();

        foreach (var ss in showtimeSeats)
        {
            var redisKey = $"hold:{showtimeId}:{ss.SeatId}";
            var success = await _redisService.SetStringAsync(redisKey, userIdText, ttl, onlyIfNotExists: true);

            if (!success)
            {
                var currentHolder = await _redisService.GetStringAsync(redisKey);
                if (currentHolder == userIdText)
                {
                    await _redisService.SetStringAsync(redisKey, userIdText, ttl);
                    success = true;
                }
            }

            if (!success)
            {
                await RollbackRedisKeysAsync(acquiredKeys);
                return (false, ss.Seat?.SeatCode ?? ss.SeatId.ToString());
            }

            acquiredKeys.Add(redisKey);
            if (ss.Id != ss.SeatId)
            {
                var ssKey = $"hold:{showtimeId}:{ss.Id}";
                await _redisService.SetStringAsync(ssKey, userIdText, ttl);
                acquiredKeys.Add(ssKey);
            }
        }

        return (true, null);
    }

    private async Task RollbackRedisKeysAsync(IEnumerable<string> keys)
    {
        foreach (var key in keys)
            await _redisService.RemoveAsync(key);
    }
}
