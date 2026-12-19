using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class ShowtimesControllerTests
{
    private readonly Mock<IScheduleService> _scheduleServiceMock = new();
    private readonly Mock<IShowtimeSeatService> _showtimeSeatServiceMock = new();
    private readonly Mock<ISeatHoldService> _seatHoldServiceMock = new();
    private readonly ShowtimesController _controller;

    public ShowtimesControllerTests()
    {
        _controller = new ShowtimesController(
            _scheduleServiceMock.Object,
            _showtimeSeatServiceMock.Object,
            _seatHoldServiceMock.Object);
    }

    [Fact]
    public async Task GetShowtimes_ReturnsOk()
    {
        var paged = new PagedResult<ShowtimeDto> { Items = new List<ShowtimeDto>(), TotalCount = 0 };
        _scheduleServiceMock.Setup(s => s.GetShowtimesAsync(null, null, null, null, null, null, 1, 20))
            .ReturnsAsync(paged);

        var result = await _controller.GetShowtimes(null, null, null, null, null, null, 1, 20);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal(paged, ok.Value);
    }
}
