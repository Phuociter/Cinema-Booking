using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Controllers;

[ApiController]
[Authorize]
[Route("api/favorites")]
public class FavoritesController : ControllerBase
{
    private readonly IFavoriteService _favoriteService;

    public FavoritesController(IFavoriteService favoriteService)
    {
        _favoriteService = favoriteService;
    }

    [HttpGet]
    public async Task<IActionResult> GetMyFavorites(CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
            return Unauthorized(new { message = "Token không hợp lệ." });

        var items = await _favoriteService.GetMyFavoritesAsync(userId, cancellationToken);
        return Ok(items);
    }

    [HttpPost("{movieId:guid}")]
    public async Task<IActionResult> AddFavorite(Guid movieId, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
            return Unauthorized(new { message = "Token không hợp lệ." });

        var result = await _favoriteService.AddFavoriteAsync(userId, movieId, cancellationToken);
        if (!result.Success)
            return StatusCode(result.StatusCode, new { message = result.Error });

        return Ok(new { message = "Đã thêm phim vào danh sách yêu thích.", movieId });
    }

    [HttpDelete("{movieId:guid}")]
    public async Task<IActionResult> RemoveFavorite(Guid movieId, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
            return Unauthorized(new { message = "Token không hợp lệ." });

        await _favoriteService.RemoveFavoriteAsync(userId, movieId, cancellationToken);
        return Ok(new { message = "Đã bỏ phim khỏi danh sách yêu thích.", movieId });
    }

    private bool TryGetCurrentUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
                  ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out userId);
    }
}
