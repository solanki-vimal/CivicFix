// ignores role/department and returns only the staff of their own department.

import axiosClient from './axiosClient';

export const getUsers = async (params = {}) => {
  const { data } = await axiosClient.get('/users', { params });
  return data; // { success, data: [...users], pagination }
};
