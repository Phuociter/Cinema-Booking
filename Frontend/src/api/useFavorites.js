import axiosInstance from './axiosInstance';

export const FAVORITES_EVENT = 'cinema-favorites-updated';

let cachedFavorites = [];
let loadedForUserId = null;
let inflightPromise = null;

const getMovieId = (movie) => String(movie?.id ?? movie?._id ?? '');

const notify = () => {
  window.dispatchEvent(new Event(FAVORITES_EVENT));
};

export const useFavorites = {
  getCached: () => cachedFavorites,

  isFavorite: (movieId) => {
    if (!movieId) return false;
    const key = String(movieId);
    return cachedFavorites.some((item) => getMovieId(item) === key);
  },

  clearCache: () => {
    cachedFavorites = [];
    loadedForUserId = null;
    inflightPromise = null;
    notify();
  },

  ensureLoaded: async (userId) => {
    if (!userId) {
      if (cachedFavorites.length > 0 || loadedForUserId !== null) {
        useFavorites.clearCache();
      }
      return [];
    }

    if (loadedForUserId === userId) {
      return cachedFavorites;
    }

    if (inflightPromise) {
      return inflightPromise;
    }

    inflightPromise = axiosInstance
      .get('/favorites')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        cachedFavorites = list;
        loadedForUserId = userId;
        notify();
        return list;
      })
      .catch((err) => {
        console.error('Lỗi khi tải danh sách phim yêu thích:', err);
        return cachedFavorites;
      })
      .finally(() => {
        inflightPromise = null;
      });

    return inflightPromise;
  },

  getFavorites: async (userId) => {
    loadedForUserId = null;
    return await useFavorites.ensureLoaded(userId);
  },

  addFavorite: async (movie) => {
    const movieId = getMovieId(movie);
    if (!movieId) return;
    await axiosInstance.post(`/favorites/${movieId}`);
    if (!cachedFavorites.some((item) => getMovieId(item) === movieId)) {
      cachedFavorites = [movie, ...cachedFavorites];
    }
    notify();
  },

  removeFavorite: async (movieId) => {
    const key = String(movieId);
    if (!key) return;
    await axiosInstance.delete(`/favorites/${key}`);
    cachedFavorites = cachedFavorites.filter((item) => getMovieId(item) !== key);
    notify();
  },
};

export default useFavorites;
