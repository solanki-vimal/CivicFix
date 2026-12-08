import axiosClient from './axiosClient';

// filters: { category, status, department, lng, lat, radius, page, limit }
// Any key with an undefined/empty value is dropped before the request goes
// out, so callers can pass a full filter object without manually pruning it.
export const getIssues = async (filters = {}) => {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );
  const { data } = await axiosClient.get('/issues', { params });
  return data; // { success, data: [...issues], meta: { pagination } }
};

// Staff and department admins: the backend scopes this queue to the signed-in
// user's department and, optionally, to issues assigned to that user.
export const getQueueIssues = async ({ status, assignedToMe, page, limit } = {}) => {
  const { data } = await axiosClient.get('/issues/queue', {
    params: { status, assignedToMe: assignedToMe ? 'true' : undefined, page, limit },
  });
  return data;
};

export const getIssueById = async (id) => {
  const { data } = await axiosClient.get(`/issues/${id}`);
  return data; // { success, data: { ...issue, statusHistory } }
};

export const toggleUpvote = async (id) => {
  const { data } = await axiosClient.patch(`/issues/${id}/upvote`);
  return data; // { success, data: { upvoteCount, hasUpvoted } }
};

export const getIssueUpvoteState = async (id) => {
  const { data } = await axiosClient.get(`/issues/${id}/upvote`);
  return data; // { success, data: { hasUpvoted } }
};

export const getComments = async (issueId, { page, limit } = {}) => {
  const { data } = await axiosClient.get(`/issues/${issueId}/comments`, { params: { page, limit } });
  return data; // { success, data: [...comments], meta: { pagination } }
};

export const addComment = async (issueId, text) => {
  const { data } = await axiosClient.post(`/issues/${issueId}/comments`, { text });
  return data; // { success, data: comment }
};

// Builds the multipart/form-data body POST /api/issues expects: flat text
// fields (lng/lat are separate, not a nested object) plus up to 3 files all
// under the field name "images" (Server/middleware/upload.js).
//
// The explicit Content-Type matters: axiosClient defaults to
// application/json, and axios 1.x converts a FormData body into JSON when it
// sees a JSON content type — silently dropping the files. Naming
// multipart/form-data here stops that, and the browser still fills in the
// boundary itself.
export const createIssue = async ({ title, description, category, location, address, images = [] }) => {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  formData.append('category', category);
  formData.append('lng', String(location.lng));
  formData.append('lat', String(location.lat));
  if (address) formData.append('address', address);
  images.forEach((file) => formData.append('images', file));

  const { data } = await axiosClient.post('/issues', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data; // { success, data: issue }
};

// The logged-in citizen's own reports, newest first (Server: GET /api/issues/mine).
// The backend only supports page/limit here, not the feed's filters.
export const getMyIssues = async ({ page, limit } = {}) => {
  const { data } = await axiosClient.get('/issues/mine', { params: { page, limit } });
  return data; // { success, data: [...issues], meta: { pagination } }
};

// Staff / dept admin / super admin: change status, priority or assignee
// (Server: PATCH /api/issues/:id/status). Send only the fields that changed.
export const updateIssueStatus = async (id, changes) => {
  const { data } = await axiosClient.patch(`/issues/${id}/status`, changes);
  return data; // { success, message, data: issue }
};
