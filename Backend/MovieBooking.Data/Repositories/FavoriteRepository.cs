using Microsoft.EntityFrameworkCore;
using MovieBooking.Data.Entities;
using MovieBooking.Data.Repositories.Interfaces;

namespace MovieBooking.Data.Repositories;

public class FavoriteRepository : IFavoriteRepository
{
    private readonly AppDbContext _context;

    public FavoriteRepository(AppDbContext context)
    {
        _context = context;
    }

    public Task<List<Movie>> GetFavoriteMoviesByUserAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        return _context.UserFavorites
            .AsNoTracking()
            .Where(uf => uf.UserId == userId && uf.Movie.DeletedAt == null)
            .OrderByDescending(uf => uf.CreatedAt)
            .Select(uf => uf.Movie)
            .ToListAsync(cancellationToken);
    }

    public Task<bool> MovieExistsAsync(
        Guid movieId,
        CancellationToken cancellationToken = default)
    {
        return _context.Movies.AnyAsync(m => m.Id == movieId, cancellationToken);
    }

    public Task<bool> ExistsAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default)
    {
        return _context.UserFavorites.AnyAsync(
            uf => uf.UserId == userId && uf.MovieId == movieId,
            cancellationToken);
    }

    public async Task AddAsync(
        UserFavorite favorite,
        CancellationToken cancellationToken = default)
    {
        _context.UserFavorites.Add(favorite);
        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task<bool> RemoveAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default)
    {
        var existing = await _context.UserFavorites
            .FirstOrDefaultAsync(
                uf => uf.UserId == userId && uf.MovieId == movieId,
                cancellationToken);

        if (existing == null)
        {
            return false;
        }

        _context.UserFavorites.Remove(existing);
        await _context.SaveChangesAsync(cancellationToken);
        return true;
    }
}
