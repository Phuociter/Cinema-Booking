using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class SnacksControllerTests
{
    private readonly Mock<ISnackService> _snackServiceMock = new();
    private readonly SnacksController _controller;

    public SnacksControllerTests()
    {
        _controller = new SnacksController(_snackServiceMock.Object);
    }

    [Fact]
    public async Task GetAllSnackCategories_ReturnsOk()
    {
        var categories = new List<SnackCategoryDto> { new() { Id = Guid.NewGuid(), Name = "Bắp rang" } };
        _snackServiceMock.Setup(s => s.GetAllSnackCategoriesAsync()).ReturnsAsync(categories);

        var result = await _controller.GetAllSnackCategories();

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(categories, ok.Value);
    }

    [Fact]
    public async Task GetAllSnacks_ReturnsOk()
    {
        var snacks = new List<SnackDto> { new() { Id = Guid.NewGuid(), Name = "Bắp phô mai" } };
        _snackServiceMock.Setup(s => s.GetAllSnacksAsync()).ReturnsAsync(snacks);

        var result = await _controller.GetAllSnacks();

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(snacks, ok.Value);
    }

    [Fact]
    public async Task CreateSnack_ReturnsCreatedAtAction()
    {
        var dto = new SnackDto { Name = "Pepsi" };
        var created = new SnackDto { Id = Guid.NewGuid(), Name = "Pepsi" };
        _snackServiceMock.Setup(s => s.CreateSnackAsync(dto)).ReturnsAsync(created);

        var result = await _controller.CreateSnack(dto);

        var createdResult = Assert.IsType<CreatedAtActionResult>(result);
        Assert.Equal(created, createdResult.Value);
    }

    [Fact]
    public async Task AddSnackToCinema_Duplicate_ReturnsBadRequest()
    {
        var cinemaId = Guid.NewGuid();
        var req = new AddCinemaSnackRequest { SnackId = Guid.NewGuid(), Price = 50000 };
        _snackServiceMock.Setup(s => s.AddSnackToCinemaAsync(cinemaId, req.SnackId, req.Price)).ReturnsAsync(false);

        var result = await _controller.AddSnackToCinema(cinemaId, req);

        Assert.IsType<BadRequestObjectResult>(result);
    }
}
