using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Controllers;

[ApiController]
[Route("api/uploads")]
[Authorize(Roles = "Admin")]
public sealed class UploadsController : ControllerBase
{
    private const long MaxFileSizeBytes = 5 * 1024 * 1024;
    private static readonly HashSet<string> AllowedFolders = new(StringComparer.OrdinalIgnoreCase)
    {
        "movies",
        "cinemas",
        "snacks",
        "actors",
        "general"
    };

    private readonly ICloudinaryImageService _cloudinaryImageService;

    public UploadsController(ICloudinaryImageService cloudinaryImageService)
    {
        _cloudinaryImageService = cloudinaryImageService;
    }

    [HttpPost("image")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> UploadImage(
        IFormFile? file,
        [FromForm] string? folder = "general",
        CancellationToken cancellationToken = default)
    {
        if (!_cloudinaryImageService.IsConfigured)
            return StatusCode(503, new { message = "Chưa cấu hình CLOUDINARY_URL trên máy chủ." });

        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Vui lòng chọn file ảnh để tải lên." });

        if (file.Length > MaxFileSizeBytes)
            return BadRequest(new { message = "Ảnh không được vượt quá 5 MB." });

        var normalizedFolder = !string.IsNullOrWhiteSpace(folder) && AllowedFolders.Contains(folder.Trim())
            ? folder.Trim().ToLowerInvariant()
            : "general";

        try
        {
            await using var stream = file.OpenReadStream();
            var result = await _cloudinaryImageService.UploadImageAsync(
                stream,
                $"cinema-booking/{normalizedFolder}",
                file.FileName,
                cancellationToken);

            if (result is null)
                return BadRequest(new { message = "Chỉ hỗ trợ định dạng ảnh PNG, JPG, WEBP hoặc GIF." });

            return Ok(new
            {
                url = result.SecureUrl,
                publicId = result.PublicId
            });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
