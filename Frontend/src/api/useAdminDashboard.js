import axiosInstance from './axiosInstance';

export const useAdminDashboard = {
  getOverview: (params) => axiosInstance.get('/reports/overview', { params }),
  getTopMovies: (params) => axiosInstance.get('/reports/top-movies', { params }),
  getOccupancyRates: (params) => axiosInstance.get('/reports/occupancy-rates', { params }),
};

export default useAdminDashboard;
