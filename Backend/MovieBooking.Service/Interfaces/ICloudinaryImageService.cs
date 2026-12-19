namespace MovieBooking.Service.Interfaces;

public sealed record CloudinaryUploadResult(string PublicId, string SecureUrl);

public interface ICloudinaryImageService
{
    bool IsConfigured { get; }

    Task<CloudinaryUploadResult?> UploadImageAsync(
        Stream source,
        string folder,
        string? fileName = null,
        CancellationToken cancellationToken = default);

    Task DeleteImageAsync(
        string publicId,
        CancellationToken cancellationToken = default);

    string? ExtractPublicIdFromUrl(string? imageUrl);
}
