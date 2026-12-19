using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Services;

namespace MovieBooking.Tests.Controllers;

public class ActorsControllerTests
{
    private readonly Mock<IActorService> _actorServiceMock = new();
    private readonly ActorsController _controller;

    public ActorsControllerTests()
    {
        _controller = new ActorsController(_actorServiceMock.Object);
    }

    [Fact]
    public async Task GetActors_AllTrue_ReturnsOkWithActors()
    {
        var actors = new List<ActorDto> { new() { Id = Guid.NewGuid(), Name = "Actor A" } };
        _actorServiceMock.Setup(s => s.GetAllActorsAsync(null, It.IsAny<CancellationToken>())).ReturnsAsync(actors);

        var result = await _controller.GetActors(search: null, all: true);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(actors, ok.Value);
    }

    [Fact]
    public async Task GetActorById_NotFound_ReturnsNotFound()
    {
        var id = Guid.NewGuid();
        _actorServiceMock.Setup(s => s.GetActorByIdAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync((ActorDto?)null);

        var result = await _controller.GetActorById(id, CancellationToken.None);

        Assert.IsType<NotFoundObjectResult>(result);
    }

    [Fact]
    public async Task DeleteActor_Success_ReturnsOk()
    {
        var id = Guid.NewGuid();
        _actorServiceMock.Setup(s => s.DeleteActorAsync(id, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await _controller.DeleteActor(id, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }
}
