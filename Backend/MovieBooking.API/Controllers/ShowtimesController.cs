using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Controllers;

[ApiController]
[Route("api/showtimes")]
public class ShowtimesController : ControllerBase
{
    private readonly IScheduleService _scheduleService;
    private readonly IShowtimeSeatService _showtimeSeatService;
    private readonly ISeatHoldService _seatHoldService;

    public ShowtimesController(
        IScheduleService scheduleService,
        IShowtimeSeatService showtimeSeatService,
        ISeatHoldService seatHoldService)
    {
        _scheduleService = scheduleService;
        _showtimeSeatService = showtimeSeatService;
        _seatHoldService = seatHoldService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<ShowtimeDto>>> GetShowtimes(
        [FromQuery] Guid? movieId,
        [FromQuery] Guid? cinemaId,
        [FromQuery] DateOnly? date,
        [FromQuery] DateOnly? dateFrom,
        [FromQuery] DateOnly? dateTo,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var result = await _scheduleService.GetShowtimesAsync(movieId, cinemaId, date, dateFrom, dateTo, status, page, pageSize);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ShowtimeDto>> GetShowtimeById(Guid id)
    {
        var showtime = await _scheduleService.GetShowtimeByIdAsync(id);
        if (showtime == null)
        {
            return NotFound(new { message = $"Không tìm thấy suất chiếu với ID: {id}" });
        }

        return Ok(showtime);
    }

    // POST /api/showtimes
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateShowtime([FromBody] CreateShowtimeRequest request)
    {
        var result = await _scheduleService.CreateShowtimeAsync(request);
        return result.Outcome switch
        {
            CreateShowtimeOutcome.Success => CreatedAtAction(nameof(GetShowtimeById), new { id = result.Data!.Id }, result.Data),
            CreateShowtimeOutcome.InvalidRequest => BadRequest(new { message = result.ErrorMessage }),
            CreateShowtimeOutcome.MovieNotFound => BadRequest(new { message = result.ErrorMessage }),
            CreateShowtimeOutcome.AuditoriumNotFound => BadRequest(new { message = result.ErrorMessage }),
            CreateShowtimeOutcome.NoPhysicalSeats => BadRequest(new { message = result.ErrorMessage }),
            CreateShowtimeOutcome.ConflictOverlap => StatusCode(409, new
            {
                message = result.ErrorMessage,
                auditoriumId = result.AuditoriumId,
                auditoriumName = result.AuditoriumName,
                startTime = result.StartTime,
                endTime = result.EndTime
            }),
            _ => StatusCode(500, new { message = "Lỗi không xác định." })
        };
    }


    // PUT /api/showtimes/{id}/cancel
    [HttpPut("{id:guid}/cancel")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CancelShowtime(Guid id)
    {
        var result = await _scheduleService.CancelShowtimeAsync(id);
        return result.Outcome switch
        {
            CancelShowtimeOutcome.Success => Ok(new
            {
                message = "Hủy suất chiếu thành công.",
                showtimeId = result.ShowtimeId,
                status = result.Status,
                cancelledPendingBookingsCount = result.CancelledPendingBookingsCount
            }),
            CancelShowtimeOutcome.NotFound => NotFound(new { message = result.ErrorMessage }),
            CancelShowtimeOutcome.AlreadyCancelled => BadRequest(new { message = result.ErrorMessage }),
            CancelShowtimeOutcome.HasPaidBookings => StatusCode(409, new { message = result.ErrorMessage }),
            _ => StatusCode(500, new { message = "Lỗi không xác định." })
        };
    }


    // PUT /api/showtimes/{id}/restore
    [HttpPut("{id:guid}/restore")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RestoreShowtime(Guid id)
    {
        var result = await _scheduleService.RestoreShowtimeAsync(id);
        return result.Outcome switch
        {
            RestoreShowtimeOutcome.Success => Ok(new
            {
                message = "Mở lại suất chiếu thành công.",
                showtimeId = result.ShowtimeId,
                status = result.Status
            }),
            RestoreShowtimeOutcome.NotFound => NotFound(new { message = result.ErrorMessage }),
            RestoreShowtimeOutcome.NotCancelled => BadRequest(new { message = result.ErrorMessage }),
            RestoreShowtimeOutcome.PastStartTime => BadRequest(new { message = result.ErrorMessage }),
            RestoreShowtimeOutcome.ConflictOverlap => StatusCode(409, new { message = result.ErrorMessage }),
            _ => StatusCode(500, new { message = "Lỗi không xác định." })
        };
    }


    // GET /api/showtimes/{id}/admin-seats
    [HttpGet("{id:guid}/admin-seats")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<IEnumerable<AdminShowtimeSeatDto>>> GetAdminShowtimeSeats(Guid id)
    {
        var result = await _showtimeSeatService.GetAdminSeatsAsync(id);
        return result.Outcome switch
        {
            AdminShowtimeSeatsOutcome.Success => Ok(result.Seats),
            AdminShowtimeSeatsOutcome.NotFound => NotFound(new { message = result.ErrorMessage }),
            _ => StatusCode(500, new { message = "Lỗi không xác định." })
        };
    }


    // PUT /api/showtimes/{id}/seats/{seatId}/maintenance
    [HttpPut("{id:guid}/seats/{seatId:guid}/maintenance")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> SetSeatMaintenance(
        Guid id,
        Guid seatId,
        [FromBody] SetSeatMaintenanceRequest request)
    {
        var result = await _showtimeSeatService.SetSeatMaintenanceAsync(id, seatId, request);
        return result.Outcome switch
        {
            SetSeatMaintenanceOutcome.Success => Ok(new
            {
                message = result.Message,
                showtimeId = result.ShowtimeId,
                seatId = result.SeatId,
                showtimeSeatId = result.ShowtimeSeatId,
                status = result.Status
            }),
            SetSeatMaintenanceOutcome.InvalidRequest => BadRequest(new { message = result.ErrorMessage }),
            SetSeatMaintenanceOutcome.ShowtimeNotFound => NotFound(new { message = result.ErrorMessage }),
            SetSeatMaintenanceOutcome.ShowtimeCancelled => StatusCode(409, new { message = result.ErrorMessage }),
            SetSeatMaintenanceOutcome.SeatNotFound => NotFound(new { message = result.ErrorMessage }),
            SetSeatMaintenanceOutcome.SeatSold => StatusCode(409, new { message = result.ErrorMessage }),
            SetSeatMaintenanceOutcome.SeatPending => StatusCode(409, new { message = result.ErrorMessage }),
            _ => StatusCode(500, new { message = "Lỗi không xác định." })
        };
    }


    [HttpGet("{id:guid}/seats")]
    public async Task<ActionResult<IEnumerable<ShowtimeSeatDto>>> GetShowtimeSeats(Guid id)
    {
        if (!await _scheduleService.ShowtimeExistsAsync(id))
        {
            return NotFound(new { message = $"Không tìm thấy suất chiếu với ID: {id}" });
        }

        // Lazy sweep: Dọn dẹp các booking pending đã hết hạn của suất chiếu này
        await _seatHoldService.CleanupExpiredPendingBookingsAsync(id);

        var seats = await _scheduleService.GetSeatsForShowtimeAsync(id);
        return Ok(seats);
    }

    [Authorize]
    [HttpPost("{id:guid}/hold-seats")]
    public async Task<IActionResult> HoldSeats(Guid id, [FromBody] HoldSeatsRequest request)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (string.IsNullOrWhiteSpace(userIdStr) || !Guid.TryParse(userIdStr, out var userId))
        {
            return Unauthorized(new { message = "Người dùng chưa đăng nhập hoặc token không hợp lệ." });
        }

        var result = await _seatHoldService.HoldShowtimeSeatsAsync(id, userId, request?.SeatIds ?? new List<Guid>());
        return StatusCode(result.StatusCode, result.Payload);
    }

    [HttpPost("/api/holds/{holdToken}/release")]
    public async Task<IActionResult> ReleaseHold(string holdToken)
    {
        var result = await _seatHoldService.ReleaseHoldAsync(holdToken);
        return StatusCode(result.StatusCode, result.Payload);
    }

    [HttpDelete("{id:guid}/hold-seats")]
    public async Task<IActionResult> ReleaseShowtimeHold(Guid id, [FromQuery] string? holdToken)
    {
        if (string.IsNullOrWhiteSpace(holdToken))
        {
            return BadRequest(new { message = "Cần cung cấp holdToken để giải phóng ghế." });
        }

        return await ReleaseHold(holdToken);
    }
}
