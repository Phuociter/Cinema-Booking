using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class FavoritesControllerTests
{
    private readonly Mock<IFavoriteService> _favoriteServiceMock = new();
    private readonly FavoritesController _controller;

    public FavoritesControllerTests()
    {
        _controller = new FavoritesController(_favoriteServiceMock.Object);
    }

    [Fact]
    public async Task GetFavorites_Authenticated_ReturnsOk()
    {
        var userId = Guid.NewGuid();
        TestHelpers.SetUser(_controller, userId);
        var movies = new List<MovieDto> { new() { Id = Guid.NewGuid(), Title = "Movie 1" } };
        _favoriteServiceMock.Setup(s => s.GetMyFavoritesAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(movies);

        var result = await _controller.GetMyFavorites(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(movies, ok.Value);
    }

    [Fact]
    public async Task GetFavorites_Unauthenticated_ReturnsUnauthorized()
    {
        TestHelpers.SetAnonymous(_controller);

        var result = await _controller.GetMyFavorites(CancellationToken.None);

        Assert.IsType<UnauthorizedObjectResult>(result);
    }

    [Fact]
    public async Task RemoveFavorite_Success_ReturnsOk()
    {
        var userId = Guid.NewGuid();
        var movieId = Guid.NewGuid();
        TestHelpers.SetUser(_controller, userId);
        _favoriteServiceMock.Setup(s => s.RemoveFavoriteAsync(userId, movieId, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await _controller.RemoveFavorite(movieId, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }
}
