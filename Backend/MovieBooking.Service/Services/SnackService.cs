using AutoMapper;
using MovieBooking.Data.Entities;
using MovieBooking.Data.Repositories;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace MovieBooking.Service.Services
{
    public class SnackService : ISnackService
    {
        private static readonly Regex SnackTextRegex = new(@"^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\s.,-]+$", RegexOptions.Compiled);
        private readonly ISnackRepository _snackRepository;
        private readonly IMapper _mapper;

        // DI inject Repository thay vì DbContext
        public SnackService(ISnackRepository snackRepository, IMapper mapper)
        {
            _snackRepository = snackRepository;
            _mapper = mapper;
        }

        // ==========================================
        // 0. DANH MỤC BẮP NƯỚC (SNACK CATEGORIES)
        // ==========================================
        public async Task<IEnumerable<SnackCategoryDto>> GetAllSnackCategoriesAsync()
        {
            var categories = await _snackRepository.GetAllSnackCategoriesAsync();
            return _mapper.Map<IEnumerable<SnackCategoryDto>>(categories);
        }

        // ==========================================
        // 1. QUẢN LÝ DANH MỤC MASTER (CHO TẤT CẢ RẠP)
        // ==========================================
        public async Task<IEnumerable<SnackDto>> GetAllSnacksAsync()
        {
            var snacks = await _snackRepository.GetAllActiveSnacksAsync();
            return _mapper.Map<IEnumerable<SnackDto>>(snacks);
        }

        public async Task<SnackDto> CreateSnackAsync(SnackDto snackDto)
        {
            ValidateSnackText(snackDto.Name, snackDto.Description);

            if (snackDto.CategoryId.HasValue && !await _snackRepository.SnackCategoryExistsAsync(snackDto.CategoryId.Value))
            {
                throw new ArgumentException("Danh mục bắp nước không tồn tại.");
            }

            var snack = new Snack
            {
                Id = Guid.NewGuid(),
                Name = snackDto.Name!.Trim(),
                CategoryId = snackDto.CategoryId,
                ImageUrl = snackDto.ImageUrl,
                Description = string.IsNullOrWhiteSpace(snackDto.Description) ? null : snackDto.Description.Trim()
            };

            await _snackRepository.AddSnackAsync(snack);
            return _mapper.Map<SnackDto>(snack);
        }

        public async Task<bool> UpdateSnackAsync(Guid id, SnackDto snackDto)
        {
            var snack = await _snackRepository.GetActiveSnackByIdAsync(id);
            if (snack == null) return false;

            ValidateSnackText(snackDto.Name, snackDto.Description);

            if (snackDto.CategoryId.HasValue && !await _snackRepository.SnackCategoryExistsAsync(snackDto.CategoryId.Value))
            {
                throw new ArgumentException("Danh mục bắp nước không tồn tại.");
            }

            snack.Name = snackDto.Name!.Trim();
            snack.CategoryId = snackDto.CategoryId ?? snack.CategoryId;
            snack.ImageUrl = snackDto.ImageUrl;
            snack.Description = string.IsNullOrWhiteSpace(snackDto.Description) ? null : snackDto.Description.Trim();

            await _snackRepository.UpdateAsync();
            return true;
        }

        private static void ValidateSnackText(string? name, string? description)
        {
            var trimmedName = name?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(trimmedName) || !SnackTextRegex.IsMatch(trimmedName))
            {
                throw new ArgumentException("Tên món không được để trống hoặc chứa ký tự đặc biệt.");
            }

            if (!string.IsNullOrWhiteSpace(description) && !SnackTextRegex.IsMatch(description.Trim()))
            {
                throw new ArgumentException("Mô tả món không được chứa ký tự đặc biệt.");
            }
        }

        public async Task<bool> DeleteSnackAsync(Guid id)
        {
            var snack = await _snackRepository.GetSnackByIdAsync(id);
            if (snack == null) return false;

            snack.DeletedAt = DateTime.UtcNow; // Xóa mềm
            await _snackRepository.UpdateAsync();
            return true;
        }

        // ==========================================
        // 2. QUẢN LÝ MENU & BẢNG GIÁ RIÊNG CHO TỪNG RẠP
        // ==========================================
        public async Task<IEnumerable<CinemaSnackDto>> GetSnacksByCinemaAsync(Guid cinemaId, bool onlyAvailable = false)
        {
            var cinemaSnacks = await _snackRepository.GetSnacksByCinemaAsync(cinemaId, onlyAvailable);
            return _mapper.Map<IEnumerable<CinemaSnackDto>>(cinemaSnacks);
        }

        public async Task<bool> AddSnackToCinemaAsync(Guid cinemaId, Guid snackId, decimal price)
        {
            var exists = await _snackRepository.CinemaSnackExistsAsync(cinemaId, snackId);
            if (exists) return false;

            var cinemaSnack = new CinemaSnack
            {
                Id = Guid.NewGuid(),
                CinemaId = cinemaId,
                SnackId = snackId,
                Price = price,
                IsAvailable = true
            };

            await _snackRepository.AddCinemaSnackAsync(cinemaSnack);
            return true;
        }

        public async Task<bool> UpdateCinemaSnackAsync(Guid cinemaId, Guid snackId, decimal price, bool isAvailable)
        {
            var cinemaSnack = await _snackRepository.GetCinemaSnackAsync(cinemaId, snackId);
            if (cinemaSnack == null) return false;

            cinemaSnack.Price = price;
            cinemaSnack.IsAvailable = isAvailable;

            await _snackRepository.UpdateAsync();
            return true;
        }

        public async Task<bool> RemoveSnackFromCinemaAsync(Guid cinemaId, Guid snackId)
        {
            var cinemaSnack = await _snackRepository.GetCinemaSnackAsync(cinemaId, snackId);
            if (cinemaSnack == null) return false;

            await _snackRepository.RemoveCinemaSnackAsync(cinemaSnack);
            return true;
        }
    }
}