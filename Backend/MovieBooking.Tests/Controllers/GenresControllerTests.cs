using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Services;

namespace MovieBooking.Tests.Controllers;

public class GenresControllerTests
{
    private readonly Mock<IMovieService> _movieServiceMock = new();
    private readonly GenresController _controller;

    public GenresControllerTests()
    {
        _controller = new GenresController(_movieServiceMock.Object);
    }

    [Fact]
    public async Task GetGenres_ReturnsOk()
    {
        var genres = new List<GenreDto> { new() { Id = Guid.NewGuid(), Name = "Action" } };
        _movieServiceMock.Setup(s => s.GetGenresAsync(It.IsAny<CancellationToken>())).ReturnsAsync(genres);

        var result = await _controller.GetGenres(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(genres, ok.Value);
    }

    [Fact]
    public async Task DeleteGenre_NotFound_ReturnsNotFound()
    {
        var id = Guid.NewGuid();
        _movieServiceMock.Setup(s => s.DeleteGenreAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync(false);

        var result = await _controller.DeleteGenre(id, CancellationToken.None);

        Assert.IsType<NotFoundObjectResult>(result);
    }
}
