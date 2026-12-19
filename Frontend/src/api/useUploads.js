import axiosInstance from './axiosInstance';

export const useUploads = {
  uploadImage: async (file, folder = 'general') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);

    return await axiosInstance.post('/uploads/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
  },
};

export default useUploads;
