using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.API.Hubs;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Services;

namespace MovieBooking.Tests.Controllers;

public class MoviesControllerTests
{
    private readonly Mock<IMovieService> _movieServiceMock = new();
    private readonly Mock<IHubContext<MovieHub>> _hubMock = new();
    private readonly Mock<ILogger<MoviesController>> _loggerMock = new();
    private readonly MoviesController _controller;

    public MoviesControllerTests()
    {
        var clientProxyMock = new Mock<IClientProxy>();
        var clientsMock = new Mock<IHubClients>();
        clientsMock.Setup(c => c.All).Returns(clientProxyMock.Object);
        _hubMock.Setup(h => h.Clients).Returns(clientsMock.Object);

        _controller = new MoviesController(_movieServiceMock.Object, _hubMock.Object, _loggerMock.Object);
    }

    [Fact]
    public async Task GetMovie_Found_ReturnsOk()
    {
        var id = Guid.NewGuid();
        var movie = new MovieDto { Id = id, Title = "Inception" };
        _movieServiceMock.Setup(s => s.GetMovieByIdAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync(movie);

        var result = await _controller.GetMovie(id, CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(movie, ok.Value);
    }

    [Fact]
    public async Task GetMovie_NotFound_ReturnsNotFound()
    {
        var id = Guid.NewGuid();
        _movieServiceMock.Setup(s => s.GetMovieByIdAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync((MovieDto?)null);

        var result = await _controller.GetMovie(id, CancellationToken.None);

        Assert.IsType<NotFoundObjectResult>(result);
    }

    [Fact]
    public async Task DeleteMovie_Success_ReturnsOk()
    {
        var id = Guid.NewGuid();
        _movieServiceMock.Setup(s => s.SoftDeleteMovieAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await _controller.DeleteMovie(id, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }
}
