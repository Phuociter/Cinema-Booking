using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Services;

namespace MovieBooking.Tests.Controllers;

public class CinemasControllerTests
{
    private readonly Mock<ICinemaService> _cinemaServiceMock = new();
    private readonly CinemasController _controller;

    public CinemasControllerTests()
    {
        _controller = new CinemasController(_cinemaServiceMock.Object);
    }

    [Fact]
    public async Task GetCities_ReturnsOk()
    {
        var cities = new List<CityDto> { new() { Id = Guid.NewGuid(), Name = "TP. Hồ Chí Minh" } };
        _cinemaServiceMock.Setup(s => s.GetCitiesAsync()).ReturnsAsync(cities);

        var result = await _controller.GetCities();

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(cities, ok.Value);
    }

    [Fact]
    public async Task GetCinemas_ReturnsOk()
    {
        var cinemas = new List<CinemaDto> { new() { Id = Guid.NewGuid(), Name = "CGV" } };
        _cinemaServiceMock.Setup(s => s.GetCinemasAsync(null)).ReturnsAsync(cinemas);

        var result = await _controller.GetCinemas(null);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(cinemas, ok.Value);
    }

    [Fact]
    public async Task GetCinemaById_NotFound_ReturnsNotFound()
    {
        var id = Guid.NewGuid();
        _cinemaServiceMock.Setup(s => s.GetCinemaByIdAsync(id)).ReturnsAsync((CinemaDto?)null);

        var result = await _controller.GetCinemaById(id);

        Assert.IsType<NotFoundObjectResult>(result);
    }

    [Fact]
    public async Task DeleteCinema_Success_ReturnsOk()
    {
        var id = Guid.NewGuid();
        _cinemaServiceMock.Setup(s => s.DeleteCinemaAsync(id)).ReturnsAsync(true);

        var result = await _controller.DeleteCinema(id);

        Assert.IsType<NoContentResult>(result);
    }
}
