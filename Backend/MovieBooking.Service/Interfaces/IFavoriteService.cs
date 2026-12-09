using MovieBooking.Service.DTOs;

namespace MovieBooking.Service.Interfaces;

public interface IFavoriteService
{
    Task<List<MovieDto>> GetMyFavoritesAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<ServiceResult<bool>> AddFavoriteAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default);

    Task<bool> RemoveFavoriteAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default);
}
