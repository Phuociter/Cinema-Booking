using MovieBooking.Data.Entities;
using MovieBooking.Data.Repositories.Interfaces;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Service.Services;

public class FavoriteService : IFavoriteService
{
    private readonly IFavoriteRepository _favoriteRepository;
    private readonly IMovieRepository _movieRepository;

    public FavoriteService(
        IFavoriteRepository favoriteRepository,
        IMovieRepository movieRepository)
    {
        _favoriteRepository = favoriteRepository;
        _movieRepository = movieRepository;
    }

    public async Task<List<MovieDto>> GetMyFavoritesAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var movies = await _favoriteRepository.GetFavoriteMoviesByUserAsync(userId, cancellationToken);
        if (movies.Count == 0)
        {
            return new List<MovieDto>();
        }

        await _movieRepository.PopulateRelationsAsync(movies, cancellationToken);
        return movies.Select(MapMovie).ToList();
    }

    public async Task<ServiceResult<bool>> AddFavoriteAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default)
    {
        if (!await _favoriteRepository.MovieExistsAsync(movieId, cancellationToken))
        {
            return ServiceResult<bool>.Fail(404, "Không tìm thấy phim.");
        }

        if (await _favoriteRepository.ExistsAsync(userId, movieId, cancellationToken))
        {
            return ServiceResult<bool>.Ok(true);
        }

        await _favoriteRepository.AddAsync(new UserFavorite
        {
            UserId = userId,
            MovieId = movieId,
            CreatedAt = DateTime.UtcNow
        }, cancellationToken);

        return ServiceResult<bool>.Ok(true);
    }

    public Task<bool> RemoveFavoriteAsync(
        Guid userId,
        Guid movieId,
        CancellationToken cancellationToken = default)
    {
        return _favoriteRepository.RemoveAsync(userId, movieId, cancellationToken);
    }

    private static MovieDto MapMovie(Movie movie) => new()
    {
        Id = movie.Id,
        Title = movie.Title,
        OriginalTitle = movie.OriginalTitle,
        Overview = movie.Overview,
        DurationMin = movie.DurationMin,
        AgeRating = movie.AgeRating,
        PosterUrl = movie.PosterUrl,
        BackdropUrl = movie.BackdropUrl,
        TrailerUrl = movie.TrailerUrl,
        ReleaseDate = movie.ReleaseDate,
        RatingScore = movie.RatingScore,
        Status = movie.Status,
        Genres = movie.MovieGenres
            .OrderBy(r => r.Genre.Name)
            .Select(r => r.Genre.Name)
            .ToList(),
        Directors = movie.MovieDirectors
            .OrderBy(r => r.Director.Name)
            .Select(r => r.Director.Name)
            .ToList(),
        DirectorIds = movie.MovieDirectors
            .Select(r => r.DirectorId)
            .ToList(),
        Actors = movie.MovieActors
            .OrderBy(r => r.Actor.Name)
            .Select(r => new MovieActorDto
            {
                ActorId = r.ActorId,
                Name = r.Actor.Name,
                ProfilePath = r.Actor.ProfilePath,
                CharacterName = r.CharacterName
            })
            .ToList()
    };
}
