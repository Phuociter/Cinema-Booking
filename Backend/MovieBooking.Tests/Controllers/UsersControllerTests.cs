using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class UsersControllerTests
{
    private readonly Mock<IUserService> _userServiceMock = new();
    private readonly Mock<IUserProfileService> _profileServiceMock = new();
    private readonly UsersController _controller;

    public UsersControllerTests()
    {
        _controller = new UsersController(_userServiceMock.Object, _profileServiceMock.Object);
    }

    [Fact]
    public async Task GetAdminUsers_ReturnsOk()
    {
        var query = new AdminUsersQuery();
        var paged = new AdminUsersPageDto(new List<AdminUserDto>(), 0, 1, 20, 0);
        _userServiceMock.Setup(s => s.GetPagedUsersAsync(query, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserServiceResult<AdminUsersPageDto>(200, paged));

        var result = await _controller.GetAdminUsers(query, CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(paged, ok.Value);
    }

    [Fact]
    public async Task GetProfile_Authenticated_ReturnsOk()
    {
        var userId = Guid.NewGuid();
        TestHelpers.SetUser(_controller, userId);
        var dto = new UserDto { Id = userId, Email = "u@test.com" };
        _profileServiceMock.Setup(s => s.GetProfileAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(dto);

        var result = await _controller.GetProfile(CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(dto, ok.Value);
    }
}
