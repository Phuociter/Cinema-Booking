using Microsoft.EntityFrameworkCore;
using MovieBooking.Data.Entities;

namespace MovieBooking.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Movie> Movies => Set<Movie>();
    public DbSet<Genre> Genres => Set<Genre>();
    public DbSet<MovieGenre> MovieGenres => Set<MovieGenre>();
    public DbSet<Director> Directors => Set<Director>();
    public DbSet<MovieDirector> MovieDirectors => Set<MovieDirector>();
    public DbSet<Actor> Actors => Set<Actor>();
    public DbSet<MovieActor> MovieActors => Set<MovieActor>();
    public DbSet<Cinema> Cinemas => Set<Cinema>();
    public DbSet<Auditorium> Auditoriums => Set<Auditorium>();
    public DbSet<SeatType> SeatTypes => Set<SeatType>();
    public DbSet<Seat> Seats => Set<Seat>();
    public DbSet<Showtime> Showtimes => Set<Showtime>();
    public DbSet<ShowtimeSeat> ShowtimeSeats => Set<ShowtimeSeat>();
    public DbSet<Snack> Snacks => Set<Snack>();
    public DbSet<CinemaSnack> CinemaSnacks => Set<CinemaSnack>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<Ticket> Tickets => Set<Ticket>();
    public DbSet<BookingSnack> BookingSnacks => Set<BookingSnack>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<City> Cities => Set<City>();
    public DbSet<SnackCategory> SnackCategories => Set<SnackCategory>();
    public DbSet<UserFavorite> UserFavorites => Set<UserFavorite>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<MovieGenre>().ToTable("moviegenres");
        modelBuilder.Entity<MovieDirector>().ToTable("moviedirectors");
        modelBuilder.Entity<MovieActor>().ToTable("movieactors");
        modelBuilder.Entity<UserRole>().ToTable("userroles");
        modelBuilder.Entity<ShowtimeSeat>().ToTable("showtimeseats");
        modelBuilder.Entity<CinemaSnack>().ToTable("cinemasnacks");
        modelBuilder.Entity<SeatType>().ToTable("seattypes");
        modelBuilder.Entity<BookingSnack>().ToTable("bookingsnacks");
        modelBuilder.Entity<City>().ToTable("cities");
        modelBuilder.Entity<SnackCategory>().ToTable("snack_categories");
        modelBuilder.Entity<UserFavorite>().ToTable("user_favorites");

        // Composite Keys
        modelBuilder.Entity<MovieGenre>().HasKey(x => new { x.MovieId, x.GenreId });
        modelBuilder.Entity<MovieDirector>().HasKey(x => new { x.MovieId, x.DirectorId });
        modelBuilder.Entity<MovieActor>().HasKey(x => new { x.MovieId, x.ActorId });
        modelBuilder.Entity<UserRole>().HasKey(x => new { x.UserId, x.RoleId });
        modelBuilder.Entity<UserFavorite>().HasKey(x => new { x.UserId, x.MovieId });

        // Unique Constraints & Indexes
        modelBuilder.Entity<Seat>()
            .HasIndex(x => new { x.AuditoriumId, x.SeatCode })
            .IsUnique();

        modelBuilder.Entity<Seat>()
            .HasIndex(x => new { x.AuditoriumId, x.RowLabel, x.ColumnNumber })
            .IsUnique();

        modelBuilder.Entity<ShowtimeSeat>()
            .HasIndex(x => new { x.ShowtimeId, x.SeatId })
            .IsUnique();

        modelBuilder.Entity<Ticket>()
            .HasIndex(x => x.ShowtimeSeatId)
            .IsUnique();

        modelBuilder.Entity<CinemaSnack>()
            .HasIndex(x => new { x.CinemaId, x.SnackId })
            .IsUnique();

        modelBuilder.Entity<Booking>()
            .HasIndex(x => x.BookingCode)
            .IsUnique();

        // Partial unique index for active users only
        modelBuilder.Entity<User>()
            .HasIndex(x => x.Email)
            .IsUnique()
            .HasFilter("\"deleted_at\" IS NULL");

        // City configuration
        modelBuilder.Entity<City>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Code).HasMaxLength(20);
            entity.Property(x => x.CreatedAt).HasDefaultValueSql("now()");
            entity.HasIndex(x => x.Name).IsUnique();
            entity.HasIndex(x => x.Code).IsUnique();
        });

        // SnackCategory configuration
        modelBuilder.Entity<SnackCategory>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(100).IsRequired();
            entity.Property(x => x.DisplayOrder).HasDefaultValue(0);
            entity.HasIndex(x => x.Name).IsUnique();
            entity.HasIndex(x => x.DeletedAt);
        });

        // UserFavorite configuration
        modelBuilder.Entity<UserFavorite>(entity =>
        {
            entity.Property(x => x.CreatedAt).HasDefaultValueSql("now()");
            entity.HasIndex(x => x.MovieId);
        });

        // Relationships & Delete Behaviors
        modelBuilder.Entity<Booking>()
            .HasOne(b => b.User)
            .WithMany(u => u.Bookings)
            .HasForeignKey(b => b.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Payment>()
            .HasOne(p => p.Booking)
            .WithMany(b => b.Payments)
            .HasForeignKey(p => p.BookingId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Auditorium>()
            .HasOne(a => a.Cinema)
            .WithMany(c => c.Auditoriums)
            .HasForeignKey(a => a.CinemaId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Showtime>()
            .HasOne(s => s.Movie)
            .WithMany(m => m.Showtimes)
            .HasForeignKey(s => s.MovieId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Showtime>()
            .HasOne(s => s.Auditorium)
            .WithMany(a => a.Showtimes)
            .HasForeignKey(s => s.AuditoriumId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Seat>()
            .HasOne(s => s.SeatType)
            .WithMany(st => st.Seats)
            .HasForeignKey(s => s.SeatTypeId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Ticket>()
            .HasOne(t => t.ShowtimeSeat)
            .WithOne(ss => ss.Ticket)
            .HasForeignKey<Ticket>(t => t.ShowtimeSeatId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<CinemaSnack>()
            .HasOne(cs => cs.Cinema)
            .WithMany(c => c.CinemaSnacks)
            .HasForeignKey(cs => cs.CinemaId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<CinemaSnack>()
            .HasOne(cs => cs.Snack)
            .WithMany(s => s.CinemaSnacks)
            .HasForeignKey(cs => cs.SnackId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<BookingSnack>()
            .HasOne(bs => bs.CinemaSnack)
            .WithMany(cs => cs.BookingSnacks)
            .HasForeignKey(bs => bs.CinemaSnackId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Cinema>()
            .HasOne(c => c.CityEntity)
            .WithMany(ct => ct.Cinemas)
            .HasForeignKey(c => c.CityId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Snack>()
            .HasOne(s => s.Category)
            .WithMany(sc => sc.Snacks)
            .HasForeignKey(s => s.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<UserFavorite>()
            .HasOne(uf => uf.User)
            .WithMany(u => u.UserFavorites)
            .HasForeignKey(uf => uf.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<UserFavorite>()
            .HasOne(uf => uf.Movie)
            .WithMany(m => m.UserFavorites)
            .HasForeignKey(uf => uf.MovieId)
            .OnDelete(DeleteBehavior.Cascade);

        // JSONB column mapping for Payment.Metadata
        modelBuilder.Entity<Payment>()
            .Property(p => p.Metadata)
            .HasColumnType("jsonb");

        // Global Query Filters for the 8 Soft-Deletable entities
        modelBuilder.Entity<User>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<Movie>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<Cinema>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<Auditorium>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<Snack>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<CinemaSnack>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<SeatType>().HasQueryFilter(x => x.DeletedAt == null);
        modelBuilder.Entity<SnackCategory>().HasQueryFilter(x => x.DeletedAt == null);

        // Chuẩn hóa tên bảng sang lowercase và tên cột sang snake_case tương thích PostgreSQL
        foreach (var entity in modelBuilder.Model.GetEntityTypes())
        {
            var tableName = entity.GetTableName();
            if (!string.IsNullOrEmpty(tableName))
            {
                entity.SetTableName(tableName.ToLower());
            }

            foreach (var property in entity.GetProperties())
            {
                property.SetColumnName(ToSnakeCase(property.Name));
            }
        }
    }

    private static string ToSnakeCase(string input)
    {
        if (string.IsNullOrEmpty(input)) return input;
        return System.Text.RegularExpressions.Regex.Replace(input, @"([a-z0-9])([A-Z])", "$1_$2").ToLower();
    }
}