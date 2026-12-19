using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class ReportsControllerTests
{
    private readonly Mock<IReportService> _reportServiceMock = new();
    private readonly ReportsController _controller;

    public ReportsControllerTests()
    {
        _controller = new ReportsController(_reportServiceMock.Object);
    }

    [Fact]
    public async Task GetOverview_ReturnsOk()
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var overview = new RevenueOverviewDto(
            today,
            today,
            new RevenueSummaryDto(1000000m, 10, 20, 100000m, null, null, null),
            new RevenuePreviousPeriodDto(today, today, 0m, 0, 0),
            new List<RevenueDailyDto>());

        _reportServiceMock.Setup(s => s.GetOverviewAsync(null, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ReportServiceResult<RevenueOverviewDto>(200, overview));

        var result = await _controller.GetOverview(null, null, CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(overview, ok.Value);
    }

    [Fact]
    public async Task GetTopMovies_ReturnsOk()
    {
        var top = new List<TopMovieReportDto> { new(Guid.NewGuid(), "Movie A", null, 10, 500000m) };
        _reportServiceMock.Setup(s => s.GetTopMoviesAsync(5, null, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ReportServiceResult<IReadOnlyList<TopMovieReportDto>>(200, top));

        var result = await _controller.GetTopMovies(5, null, null, CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(top, ok.Value);
    }
}
