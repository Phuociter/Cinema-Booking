import axiosInstance from './axiosInstance';

export const useSnacks = {
    getSnackCategories: async () => {
        try {
            const response = await axiosInstance.get('/snack-categories');
            return Array.isArray(response) ? response : response?.data || [];
        } catch (error) {
            console.error("Lỗi khi lấy danh mục bắp nước:", error);
            return [];
        }
    },

    getAllSnacks: async () => {
        try {
            const response = await axiosInstance.get('/snacks');
            return response.data || response;
        } catch (error) {
            console.error("Lỗi khi lấy danh sách bắp nước:", error);
            return [];
        }
    },

    getCinemaSnacks: async (cinemaId) => {
        try {
            const response = await axiosInstance.get(`/cinemas/${cinemaId}/snacks?onlyAvailable=true`);
            return response.data || response;
        } catch (error) {
            console.error(`Lỗi khi lấy menu bắp nước cho rạp ${cinemaId}:`, error);
            return [];
        }
    },

    getAdminCinemaSnacks: async (cinemaId) => {
        const response = await axiosInstance.get(`/cinemas/${cinemaId}/snacks?onlyAvailable=false`);
        return Array.isArray(response) ? response : response?.data || [];
    },

    createSnack: async (payload) => {
        const response = await axiosInstance.post('/snacks', payload);
        return response?.data || response;
    },

    updateSnack: async (snackId, payload) => {
        const response = await axiosInstance.put(`/snacks/${snackId}`, payload);
        return response?.data || response;
    },

    addSnackToCinema: async (cinemaId, payload) => {
        const response = await axiosInstance.post(`/cinemas/${cinemaId}/snacks`, payload);
        return response?.data || response;
    },

    updateCinemaSnack: async (cinemaId, snackId, payload) => {
        const response = await axiosInstance.put(`/cinemas/${cinemaId}/snacks/${snackId}`, payload);
        return response?.data || response;
    }
};

export default useSnacks;