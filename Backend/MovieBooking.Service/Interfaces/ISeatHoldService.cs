namespace MovieBooking.Service.Interfaces;

public sealed record SeatHoldActionResult(int StatusCode, object Payload);

public interface ISeatHoldService
{
    Task CleanupExpiredPendingBookingsAsync(Guid showtimeId);
    Task<SeatHoldActionResult> HoldShowtimeSeatsAsync(Guid showtimeId, Guid userId, List<Guid> seatIds);
    Task<SeatHoldActionResult> ReleaseHoldAsync(string holdToken);
    Task<SeatHoldActionResult> HoldSeatIdsAtomicAsync(Guid showtimeId, Guid userId, List<Guid> showtimeSeatIds);
}
