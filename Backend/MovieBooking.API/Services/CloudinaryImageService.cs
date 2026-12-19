using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.API.Services;

public sealed class CloudinaryImageService : ICloudinaryImageService
{
    private const long MaxImageBytes = 5 * 1024 * 1024;
    private readonly HttpClient _httpClient;
    private readonly ILogger<CloudinaryImageService> _logger;
    private readonly string? _cloudName;
    private readonly string? _apiKey;
    private readonly string? _apiSecret;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_cloudName)
        && !string.IsNullOrWhiteSpace(_apiKey)
        && !string.IsNullOrWhiteSpace(_apiSecret);

    public CloudinaryImageService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<CloudinaryImageService> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
        (_cloudName, _apiKey, _apiSecret) = ResolveCredentials(configuration);
    }

    public async Task<CloudinaryUploadResult?> UploadImageAsync(
        Stream source,
        string folder,
        string? fileName = null,
        CancellationToken cancellationToken = default)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("Chưa cấu hình Cloudinary (CLOUDINARY_URL) trên máy chủ.");

        var bytes = await ReadBoundedBytesAsync(source, MaxImageBytes, cancellationToken);
        if (bytes is null)
            throw new InvalidOperationException("Ảnh vượt quá giới hạn tối đa 5 MB.");

        var extension = DetectImageExtension(bytes);
        if (extension is null)
            return null;

        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
        var cleanFolder = SanitizeFolder(folder);
        var signature = ComputeSignature(
            new SortedDictionary<string, string>(StringComparer.Ordinal)
            {
                ["folder"] = cleanFolder,
                ["timestamp"] = timestamp
            },
            _apiSecret!);

        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(bytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(GetMimeType(extension));
        var uploadName = string.IsNullOrWhiteSpace(fileName)
            ? $"{Guid.NewGuid():N}.{extension}"
            : $"{Path.GetFileNameWithoutExtension(fileName)}.{extension}";

        form.Add(fileContent, "file", uploadName);
        form.Add(new StringContent(_apiKey!), "api_key");
        form.Add(new StringContent(timestamp), "timestamp");
        form.Add(new StringContent(cleanFolder), "folder");
        form.Add(new StringContent(signature), "signature");

        var endpoint = $"https://api.cloudinary.com/v1_1/{_cloudName}/image/upload";
        using var response = await _httpClient.PostAsync(endpoint, form, cancellationToken);
        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogError("Cloudinary upload failed ({StatusCode}): {Body}", (int)response.StatusCode, responseBody);
            throw new InvalidOperationException("Không thể tải ảnh lên Cloudinary. Vui lòng kiểm tra lại cấu hình.");
        }

        using var doc = JsonDocument.Parse(responseBody);
        var root = doc.RootElement;
        var publicId = root.TryGetProperty("public_id", out var pid) ? pid.GetString() : null;
        var secureUrl = root.TryGetProperty("secure_url", out var url) ? url.GetString() : null;

        if (string.IsNullOrWhiteSpace(publicId) || string.IsNullOrWhiteSpace(secureUrl))
            throw new InvalidOperationException("Phản hồi Cloudinary không hợp lệ.");

        return new CloudinaryUploadResult(publicId, secureUrl);
    }

    public async Task DeleteImageAsync(string publicId, CancellationToken cancellationToken = default)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(publicId))
            return;

        try
        {
            var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
            var signature = ComputeSignature(
                new SortedDictionary<string, string>(StringComparer.Ordinal)
                {
                    ["public_id"] = publicId,
                    ["timestamp"] = timestamp
                },
                _apiSecret!);

            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["public_id"] = publicId,
                ["api_key"] = _apiKey!,
                ["timestamp"] = timestamp,
                ["signature"] = signature
            });

            var endpoint = $"https://api.cloudinary.com/v1_1/{_cloudName}/image/destroy";
            using var response = await _httpClient.PostAsync(endpoint, form, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Cloudinary destroy returned {StatusCode} for {PublicId}", (int)response.StatusCode, publicId);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not delete Cloudinary asset {PublicId}", publicId);
        }
    }

    public string? ExtractPublicIdFromUrl(string? imageUrl)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(imageUrl))
            return null;

        var prefix = $"https://res.cloudinary.com/{_cloudName}/image/upload/";
        if (!imageUrl.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            return null;

        var remainder = imageUrl[prefix.Length..].Split('?', '#')[0];
        var segments = remainder.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var startIndex = segments.Length > 0 && segments[0].StartsWith('v') && segments[0].Length > 1 && segments[0][1..].All(char.IsDigit)
            ? 1
            : 0;
        if (startIndex >= segments.Length)
            return null;

        var joined = string.Join('/', segments[startIndex..]);
        var lastDot = joined.LastIndexOf('.');
        return lastDot > 0 ? joined[..lastDot] : joined;
    }

    private static (string? CloudName, string? ApiKey, string? ApiSecret) ResolveCredentials(IConfiguration configuration)
    {
        var rawUrl = configuration["CLOUDINARY_URL"]
            ?? configuration["Cloudinary:Url"]
            ?? Environment.GetEnvironmentVariable("CLOUDINARY_URL");

        if (!string.IsNullOrWhiteSpace(rawUrl)
            && Uri.TryCreate(rawUrl.Trim(), UriKind.Absolute, out var uri)
            && string.Equals(uri.Scheme, "cloudinary", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(uri.UserInfo)
            && !string.IsNullOrWhiteSpace(uri.Host))
        {
            var parts = uri.UserInfo.Split(':', 2);
            if (parts.Length == 2 && !string.IsNullOrWhiteSpace(parts[0]) && !string.IsNullOrWhiteSpace(parts[1]))
            {
                return (uri.Host, Uri.UnescapeDataString(parts[0]), Uri.UnescapeDataString(parts[1]));
            }
        }

        var cloudName = configuration["CLOUDINARY_CLOUD_NAME"]
            ?? configuration["Cloudinary:CloudName"]
            ?? Environment.GetEnvironmentVariable("CLOUDINARY_CLOUD_NAME");
        var apiKey = configuration["CLOUDINARY_API_KEY"]
            ?? configuration["Cloudinary:ApiKey"]
            ?? Environment.GetEnvironmentVariable("CLOUDINARY_API_KEY");
        var apiSecret = configuration["CLOUDINARY_API_SECRET"]
            ?? configuration["Cloudinary:ApiSecret"]
            ?? Environment.GetEnvironmentVariable("CLOUDINARY_API_SECRET");

        return (cloudName?.Trim(), apiKey?.Trim(), apiSecret?.Trim());
    }

    private static string ComputeSignature(SortedDictionary<string, string> parameters, string apiSecret)
    {
        var payload = string.Join("&", parameters.Select(kv => $"{kv.Key}={kv.Value}")) + apiSecret;
        var hash = SHA1.HashData(Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    private static string SanitizeFolder(string folder)
    {
        var clean = (folder ?? string.Empty).Trim().Trim('/');
        return string.IsNullOrWhiteSpace(clean) ? "cinema-booking/general" : clean;
    }

    private static async Task<byte[]?> ReadBoundedBytesAsync(Stream source, long maxBytes, CancellationToken cancellationToken)
    {
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        long total = 0;
        int read;
        while ((read = await source.ReadAsync(chunk, cancellationToken)) > 0)
        {
            total += read;
            if (total > maxBytes)
                return null;
            buffer.Write(chunk, 0, read);
        }
        return buffer.ToArray();
    }

    private static string? DetectImageExtension(byte[] bytes)
    {
        if (bytes.Length >= 8
            && bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
            return "png";
        if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
            return "jpg";
        if (bytes.Length >= 12
            && bytes.AsSpan(0, 4).SequenceEqual("RIFF"u8)
            && bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8))
            return "webp";
        if (bytes.Length >= 6
            && (bytes.AsSpan(0, 6).SequenceEqual("GIF87a"u8) || bytes.AsSpan(0, 6).SequenceEqual("GIF89a"u8)))
            return "gif";
        return null;
    }

    private static string GetMimeType(string extension) => extension switch
    {
        "png" => "image/png",
        "jpg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => "application/octet-stream"
    };
}
