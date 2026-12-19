using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Controllers;

[ApiController]
[Authorize]
[Route("api/showtimes/{showtimeId:guid}/seat-holds")]
public class SeatHoldsController : ControllerBase
{
    private readonly ISeatHoldService _seatHoldService;

    public SeatHoldsController(ISeatHoldService seatHoldService)
    {
        _seatHoldService = seatHoldService;
    }

    [HttpPost]
    public async Task<IActionResult> HoldSeats(
        Guid showtimeId,
        [FromBody] SeatHoldApiRequest request)
    {
        var userIdText =
            User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        if (!Guid.TryParse(userIdText, out var userId))
        {
            return Unauthorized(new
            {
                message = "Không xác định được người dùng đăng nhập."
            });
        }

        var result = await _seatHoldService.HoldSeatIdsAtomicAsync(
            showtimeId,
            userId,
            request?.ShowtimeSeatIds ?? new List<Guid>());

        return StatusCode(result.StatusCode, result.Payload);
    }
}

public class SeatHoldApiRequest
{
    public List<Guid> ShowtimeSeatIds { get; set; } = new();
}
