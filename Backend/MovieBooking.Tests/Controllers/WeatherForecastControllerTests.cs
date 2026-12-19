using Microsoft.Extensions.Logging;
using Moq;
using MovieBooking.API.Controllers;

namespace MovieBooking.Tests.Controllers;

public class WeatherForecastControllerTests
{
    [Fact]
    public void Get_ReturnsFiveForecasts()
    {
        var loggerMock = new Mock<ILogger<WeatherForecastController>>();
        var controller = new WeatherForecastController(loggerMock.Object);

        var result = controller.Get();

        Assert.Equal(5, result.Count());
    }
}
