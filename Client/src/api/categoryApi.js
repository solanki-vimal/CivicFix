import axiosClient from './axiosClient';

export const getCategories = async (departmentId) => {
  const { data } = await axiosClient.get('/categories', {
    params: departmentId ? { department: departmentId } : {},
  });
  return data; // { success, data: [...categories] }
};

export const getManagedCategories = async (departmentId) => {
  const { data } = await axiosClient.get('/categories/manage', {
    params: departmentId ? { department: departmentId } : {},
  });
  return data;
};

export const createCategory = async (values) => {
  const { data } = await axiosClient.post('/categories', values);
  return data;
};

export const updateCategory = async (id, changes) => {
  const { data } = await axiosClient.patch(`/categories/${id}`, changes);
  return data;
};
