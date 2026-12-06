import axiosClient from './axiosClient';

export const getDepartments = async () => {
  const { data } = await axiosClient.get('/departments');
  return data; // { success, data: [...departments] }
};

export const getManagedDepartments = async () => {
  const { data } = await axiosClient.get('/departments/manage');
  return data;
};

export const createDepartment = async (values) => {
  const { data } = await axiosClient.post('/departments', values);
  return data;
};

export const updateDepartment = async (id, changes) => {
  const { data } = await axiosClient.patch(`/departments/${id}`, changes);
  return data;
};
