// ignores role/department and returns only the staff of their own department.

import axiosClient from './axiosClient';

export const getUsers = async (params = {}) => {
  const { data } = await axiosClient.get('/users', { params });
  return data; // { success, data: [...users], meta: { pagination } }
};

export const updateUserRole = async (id, changes) => {
  const { data } = await axiosClient.patch(`/users/${id}/role`, changes);
  return data;
};

export const updateUserStatus = async (id, isActive) => {
  const { data } = await axiosClient.patch(`/users/${id}/status`, { isActive });
  return data;
};
