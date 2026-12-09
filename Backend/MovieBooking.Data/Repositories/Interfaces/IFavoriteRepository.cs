using MovieBooking.Data.Entities;

namespace MovieBooking.Data.Repositories.Interfaces;

public interface IFavoriteRepository
{
    Task<List<Movie>> GetFavoriteMoviesByUserAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<bool> MovieExistsAsync(
        Guid movieId,
        CancellationToken cancellationToken = default);

    Task<bool> ExistsAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default);

    Task AddAsync(
        UserFavorite favorite,
        CancellationToken cancellationToken = default);

    Task<bool> RemoveAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default);
}
