import axiosClient from './axiosClient';

export const getNotifications = async ({ page = 1, limit = 10 } = {}) => {
  const { data } = await axiosClient.get('/notifications', { params: { page, limit } });
  return data;
};

export const markNotificationRead = async (id) => {
  const { data } = await axiosClient.patch(`/notifications/${id}/read`);
  return data;
};

export const markAllNotificationsRead = async () => {
  const { data } = await axiosClient.patch('/notifications/read-all');
  return data;
};
