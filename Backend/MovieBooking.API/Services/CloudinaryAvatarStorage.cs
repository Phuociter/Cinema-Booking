using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Services;

public sealed class CloudinaryAvatarStorage : IAvatarStorage
{
    private const string AvatarFolder = "cinema-booking/avatars";
    private readonly ICloudinaryImageService _cloudinary;
    private readonly AvatarStorage _localFallback;

    public CloudinaryAvatarStorage(
        ICloudinaryImageService cloudinary,
        AvatarStorage localFallback)
    {
        _cloudinary = cloudinary;
        _localFallback = localFallback;
    }

    public async Task<StoredAvatar?> SaveAsync(Stream source, CancellationToken cancellationToken)
    {
        if (!_cloudinary.IsConfigured)
            return await _localFallback.SaveAsync(source, cancellationToken);

        var uploaded = await _cloudinary.UploadImageAsync(source, AvatarFolder, null, cancellationToken);
        return uploaded is null ? null : new StoredAvatar(uploaded.PublicId, uploaded.SecureUrl);
    }

    public void DeletePreviousLocalAvatar(string? avatarUrl, string newFileName)
    {
        _localFallback.DeletePreviousLocalAvatar(avatarUrl, newFileName);

        var previousPublicId = _cloudinary.ExtractPublicIdFromUrl(avatarUrl);
        if (!string.IsNullOrWhiteSpace(previousPublicId)
            && !string.Equals(previousPublicId, newFileName, StringComparison.Ordinal))
        {
            _ = _cloudinary.DeleteImageAsync(previousPublicId);
        }
    }

    public void DeleteFile(StoredAvatar file)
    {
        if (!_cloudinary.IsConfigured || file.Url.StartsWith("/uploads/", StringComparison.Ordinal))
        {
            _localFallback.DeleteFile(file);
            return;
        }

        _ = _cloudinary.DeleteImageAsync(file.FileName);
    }
}
